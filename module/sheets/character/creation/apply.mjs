// module/sheets/character/creation/apply.mjs
// Тонкий фасад итогового применения Мастера создания персонажа.

import { applyCreationActorState, applyCreationPostPools, prepareCreationContext } from "./apply-actor-state.mjs";
import { applyCreationOrigins } from "./apply-origins.mjs";
import { applyCreationGrants } from "./apply-grants.mjs";
import { flushTalentHookQueue } from "../../../helpers/talent-queue.mjs";

export class ApplyCreationMixin {
  /**
   * Мастер создания персонажа: Раса → Субраса → Мировоззрение → Архетип.
   * Применяет всё разом (характеристики только в пустые поля, Черты/импланты — недостающие).
   */
  async _applyCreation(params) {
    const ctx = prepareCreationContext(this, params);
    const { appliedPaths, rolledRaceFate, nextSubXp, rolledStartCor, fastLearnerXpBonus, fastLearnerPct } = await applyCreationActorState(this, ctx);
    const { traits: originTraits, nlx } = await applyCreationOrigins(this, ctx);
    const grants = await applyCreationGrants(this, ctx, { appliedPaths, nlx });
    // Сбрасываем очередь хуков талантов (Sound Constitution / Psy Rating) ДО _applyLegion (Имперские Кулаки +5 Ран),
    // чтобы не было асинхронной гонки записи system.wounds.max.
    await flushTalentHookQueue(this.actor);
    if (ctx.raceKey === "astartes") {
      if (ctx.geneSeed?.legion && typeof this._applyLegion === "function") {
        await this._applyLegion({ silent: true, autoCurse: true });
      } else if (typeof this._syncGeneOrganItems === "function") {
        await this._syncGeneOrganItems();
      }
    }
    await applyCreationPostPools(this, ctx, { rolledRaceFate, appliedPaths });

    const totalTraits = originTraits + grants.traits;
    const subXpNote = nextSubXp > 0 ? `, субраса −${nextSubXp} XP` : "";
    const flNote = fastLearnerXpBonus ? `, Ловит на Лету (${fastLearnerPct > 0 ? "+" : ""}${fastLearnerPct}%): ${fastLearnerXpBonus > 0 ? "+" : ""}${fastLearnerXpBonus} XP` : "";
    const corNote = rolledStartCor > 0 ? `, Порча +${rolledStartCor}` : "";
    ui?.notifications?.info?.(
      `🧙 Создание: ${ctx.race?.label}${ctx.arch ? ` / ${ctx.arch.name}` : ""} — `
      + `Черт ${totalTraits}, Талантов ${grants.talents}`
      + `${grants.psychicPowers ? `, Психосил ${grants.psychicPowers}` : ""}`
      + `${grants.techPowers ? `, Техночудес ${grants.techPowers}` : ""}`
      + `${grants.navigatorPowers ? `, Сил навигатора ${grants.navigatorPowers}` : ""}`
      + `${grants.houseResult.mutations ? `, Мутаций навигатора ${grants.houseResult.mutations}` : ""}`
      + `${grants.houseResult.corruption ? `, Порчи Дома ${grants.houseResult.corruption}` : ""}`
      + `${grants.prayers ? `, Молитв ${grants.prayers}` : ""}`
      + `${grants.miracles ? `, Чудес ${grants.miracles}` : ""}, `
      + `Навыков ${grants.grantedSkills} (бесплатно)`
      + `${grants.implants ? `, имплантов ${grants.implants}` : ""}, `
      + `снаряжения ${grants.gearN}${corNote}${flNote}${subXpNote}.`
    );
  }
}
