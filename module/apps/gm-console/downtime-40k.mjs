// module/apps/gm-console/downtime-40k.mjs
// Межсезонье и Варп-Перелёт Warhammer 40k для всего отряда и флагмана:
//  • Лечение / Апотекарион, Тренировки (+XP), Обслуживание оружия и брони,
//    Приобретение (тест ФП / Коммерции), Крафт и исследования, Очищение от Порчи/Безумия,
//    Интриги и слухи, Корабельный ремонт и пополнение припасов.

import {
  GMC_TPL, esc, safeImg, plural, makeAppBase, decorateApp, refuse, ensureGmcTemplates
} from "./util.mjs";
import { shipMoraleMaximum } from "../../constants/ship.mjs";
import { batchUpdateActors } from "../../helpers/batch-update.mjs";
import { postSimpleCard } from "./cards.mjs";
import { getPartyActors, applyHealing, rollSkillCheck } from "./adapter.mjs";
import { fastLearnerPctFromActor, applyFastLearnerXp } from "../../constants/fast-learner.mjs";
import { appendSessionLog } from "./campaign-hub.mjs";

const BaseApp = makeAppBase();

export const DOWNTIME_ACTIVITIES_40K = Object.freeze([
  { key: "heal",     label: "Лечение и Апотекарион (снятие ран, критов и усталости)" },
  { key: "train",    label: "Боевые тренировки и тактика (+50..150 XP)" },
  { key: "maintain", label: "Обслуживание оружия и брони (перезарядка, снятие сбоев)" },
  { key: "acquire",  label: "Приобретение редкостей (тест Коммерции / ФП)" },
  { key: "purify",   label: "Молитва и очищение разума (−Порча / −Безумие)" },
  { key: "intel",    label: "Сбор слухов и интриги (тест Дознания)" },
  { key: "craft",    label: "Крафт / Биолаборатория / Исследования" },
  { key: "free",     label: "Свободное занятие / ролевая заметка" }
]);

export function openDowntime40k() {
  if (!globalThis.game?.user?.isGM) return refuse("Межсезонье доступно только ГМу.");
  const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-downtime") ?? new Downtime40kApp();
  app.render({ force: true });
  return app;
}

export class Downtime40kApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-downtime",
    classes: ["warhammer-dbc", "wh-gmc-app", "wh-gmc-downtime"],
    window: { title: "Межсезонье и Варп-Перелёт 40k", icon: "fa-solid fa-hourglass-half", resizable: true },
    position: { width: 680, height: 540 },
    actions: {
      openCraft: Downtime40kApp.#onOpenCraft,
      runDowntime: Downtime40kApp.#onRunDowntime
    }
  };

  static PARTS = { main: { template: `${GMC_TPL}/downtime.hbs` } };

  async _prepareContext() {
    await ensureGmcTemplates([`${GMC_TPL}/downtime.hbs`]);
    const heroes = getPartyActors().map(a => ({ id: a.id, name: a.name, img: safeImg(a.img) }));
    const ships = (globalThis.game?.actors?.contents ?? [])
      .filter(a => a.type === "ship" && a.system?.shipRelation === "player")
      .map(a => ({ id: a.id, name: a.name }));
    return { days: 7, ships, hasShip: !!ships.length, pickShip: ships.length > 1, heroes, activities: DOWNTIME_ACTIVITIES_40K };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    decorateApp(this.element);
  }

  static #onOpenCraft() { globalThis.game?.warhammerDBC?.openCraftWorkshop?.(); }

  static async #onRunDowntime() {
    const el = this.element;
    const days = Math.max(1, Math.min(180, Number(el?.querySelector("input[name='dtDays']")?.value) || 7));
    const repairShip = Boolean(el?.querySelector("input[name='dtShip']")?.checked);
    const ship = repairShip ? game.actors.get(el?.querySelector("select[name='dtFlagship']")?.value) : null;
    if (repairShip && (ship?.type !== "ship" || ship.system.shipRelation !== "player")) {
      return refuse("Выберите флагман из кораблей отряда.");
    }
    const heroes = getPartyActors();
    if (!heroes.length) return refuse("Нет героев для межсезонья.");

    const lines = [];
    const actorBatch = [];
    for (const a of heroes) {
      const act = el?.querySelector(`select[name='dtAct_${a.id}']`)?.value || "heal";
      const note = el?.querySelector(`input[name='dtNote_${a.id}']`)?.value?.trim() || "";
      const s = a.system || {};

      if (act === "heal") {
        const healAmt = Math.max(4, days * 2);
        await applyHealing(a, healAmt, { clearFatigue: true, clearCrit: days >= 5 });
        lines.push(`<b>${esc(a.name)}:</b> лечение в лазарете (+${healAmt} ран, усталость снята${days >= 5 ? ", крит-раны залечены" : ""}).${note ? ` <i>${esc(note)}</i>` : ""}`);
      } else if (act === "train") {
        const baseXp = Math.min(200, Math.max(50, Math.round(days / 7) * 50));
        const flPct = fastLearnerPctFromActor(a);
        const calc = applyFastLearnerXp(baseXp, flPct);
        actorBatch.push({ actor: a, patch: { "system.experience.total": (Number(s.experience?.total) || 0) + calc.total } });
        const flStr = calc.bonus !== 0 ? ` (база ${baseXp}, Fast Learner ${flPct > 0 ? "+" : ""}${flPct}%)` : "";
        lines.push(`<b>${esc(a.name)}:</b> усердные тренировки (+${calc.total} XP${flStr}).${note ? ` <i>${esc(note)}</i>` : ""}`);
      } else if (act === "maintain") {
        const updates = [];
        for (const it of a.items) {
          if (it.type === "weapon") {
            const clip = Number(it.system?.magazineMax) || Number(it.system?.clip) || 0;
            const patch = { _id: it.id, "system.needsRecharge": false };
            if (clip > 0) patch["system.magazineCur"] = clip;
            updates.push(patch);
          }
        }
        if (updates.length) await a.updateEmbeddedDocuments("Item", updates);
        lines.push(`<b>${esc(a.name)}:</b> полное техобслуживание арсенала (обслужено единиц: ${updates.length}).${note ? ` <i>${esc(note)}</i>` : ""}`);
      } else if (act === "acquire") {
        const r = await rollSkillCheck(a, "commerce", { messageMode: "gm", labelOverride: "Межсезонье: Приобретение" });
        const txt = r?.result?.success ? `успех (+${r.result.deg} степ.) — товар найден!` : "поиск не дал результата.";
        lines.push(`<b>${esc(a.name)}:</b> поиск редкостей — ${txt}${note ? ` <i>${esc(note)}</i>` : ""}`);
      } else if (act === "purify") {
        const r = await rollSkillCheck(a, "char:wp", { messageMode: "gm", labelOverride: "Межсезонье: Очищение" });
        const delta = r?.result?.success ? Math.min(3, r.result.deg) : 1;
        actorBatch.push({
          actor: a,
          patch: {
            "system.insanity.value": Math.max(0, (Number(s.insanity?.value) || 0) - delta),
            "system.fatigue.value": 0
          }
        });
        lines.push(`<b>${esc(a.name)}:</b> молитвы и покой (−${delta} Безумия, усталость снята).${note ? ` <i>${esc(note)}</i>` : ""}`);
      } else if (act === "intel") {
        const r = await rollSkillCheck(a, "inquiry", { messageMode: "gm", labelOverride: "Межсезонье: Сбор слухов" });
        const txt = r?.result?.success ? `добыто зацепок: ${Math.min(3, r.result.deg)}!` : "слухи оказались пустыми.";
        lines.push(`<b>${esc(a.name)}:</b> работа с информаторами — ${txt}${note ? ` <i>${esc(note)}</i>` : ""}`);
      } else if (act === "craft") {
        lines.push(`<b>${esc(a.name)}:</b> работа в мастерской / биолаборатории (${days} дн.).${note ? ` <i>${esc(note)}</i>` : ""}`);
      } else {
        lines.push(`<b>${esc(a.name)}:</b> ${note ? esc(note) : "свободные дела и отдых."}`);
      }
    }
    if (actorBatch.length) await batchUpdateActors(actorBatch);

    if (repairShip) {
      if (ship) {
        const hiMax = Number(ship.system?.derived?.hullIntegrityMax) || Number(ship.system?.hullIntegrity?.max) || 0;
        const hiCur = Number(ship.system?.hullIntegrity?.value) || 0;
        const rep = Math.max(0, Math.min(Math.max(0, hiMax - hiCur), Math.max(2, Math.round(days / 2))));
        const upd = {};
        if (rep > 0) upd["system.hullIntegrity.value"] = hiCur + rep;
        const morMax = shipMoraleMaximum(ship.system);
        const morCur = Number(ship.system?.crew?.morale) || 0;
        if (morCur < morMax) {
          upd["system.crew.morale"] = Math.min(morMax, morCur + 5);
        }
        if (Object.keys(upd).length) await ship.update(upd);
        lines.push(`<b>Флагман «${esc(ship.name)}»:</b> ремонт корпуса (+${rep}), мораль экипажа восстановлена.`);
      }
    }

    const body = `<ul style="margin:0;padding-left:16px">${lines.map(l => `<li>${l}</li>`).join("")}</ul>`;
    await postSimpleCard(null, `Итоги межсезонья (${days} ${plural(days, "день", "дня", "дней")})`, body, {
      icon: "fa-solid fa-hourglass-half"
    });
    await appendSessionLog(`Проведено межсезонье (${days} дн.) для ${heroes.length} героев.`, { category: "downtime", isPublic: true });
    this.close();
  }
}
