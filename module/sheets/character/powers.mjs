import { navigatorBlockingPower, navigatorFatigue, navigatorTest, navigatorProximity, tracksInStars, evaluateNavigatorPowerEffect, buildNavigatorActionButtonsHtml } from "../../helpers/navigator.mjs";
import { WhDialog as NavigatorDialog } from "../../helpers/dialog.mjs";
// module/sheets/character/powers.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { techIcon } from "../../constants/tech-icons.mjs";
import { evalTest, rollTest, testNotes, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { _resolveCharFormula } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
import { miracleMetaByName } from "../../helpers/toad-rules.mjs";
import { anathemaPrayer } from "../../elite/loyal-rules.mjs";
import {
  FAITH_NS,
  getFaithMiracleSpec,
  getFaithPrayerSpec,
  buildMiracleActiveEffectData,
  buildPrayerActiveEffectData,
  computeBlindingRadianceCorruptionDamage,
  TRUE_FAITH_SPENDS,
  canSpendShieldOfSpirit,
  canSpendAbhorCorruption,
  canSpendPriceOfFlesh
} from "../../constants/faith-mechanics.mjs";

function _iterEffects(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  if (typeof ef[Symbol.iterator] === "function") return [...ef];
  return [];
}

function _isOwnedActor(actor, casterActor) {
  if (!actor) return false;
  if (actor === casterActor) return true;
  return Boolean(actor.isOwner || globalThis.game?.user?.isGM);
}

function _actorIdentityKey(actor) {
  return actor?.uuid || actor?.id || actor?._id || actor;
}

/** Собирает уникальных союзных акторов из game.user.targets (с учётом лимита и alliesOnly). */
function _resolveFaithTargets(casterActor, { maxTargets = 1, alliesOnly = false, includeSelf = true } = {}) {
  const cap = Math.max(0, Number(maxTargets) || 0);
  const owned = [];
  const unowned = [];
  const seen = new Set();
  const casterKey = _actorIdentityKey(casterActor);
  let count = 0;

  const pushTarget = (actor) => {
    if (!actor || count >= cap) return;
    const k = _actorIdentityKey(actor);
    if (seen.has(k)) return;
    seen.add(k);
    count += 1;
    if (_isOwnedActor(actor, casterActor)) owned.push(actor);
    else unowned.push(actor);
  };

  if (alliesOnly) {
    seen.add(casterKey);
  } else if (includeSelf && casterActor) {
    pushTarget(casterActor);
  }

  for (const tok of [...(globalThis.game?.user?.targets ?? [])]) {
    if (count >= cap) break;
    const a = tok?.actor ?? tok?.document?.actor ?? null;
    if (!a) continue;
    pushTarget(a);
  }
  return { owned, unowned };
}

/** Собирает кастера и всех доступных/подконтрольных акторов в мире/сцене/бою для снятия эффектов. */
function _collectOwnedWorldActors(casterActor) {
  const out = [];
  const seen = new Set();
  const add = (a) => {
    if (!a || !_isOwnedActor(a, casterActor)) return;
    const k = _actorIdentityKey(a);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(a);
  };
  add(casterActor);
  for (const a of (globalThis.game?.actors ?? [])) add(a);
  for (const t of (globalThis.canvas?.tokens?.placeables ?? [])) add(t?.actor);
  for (const c of (globalThis.game?.combat?.combatants ?? [])) add(c?.actor);
  return out;
}

async function _replaceActorFaithEffect(targetActor, aeData, matchOldFn) {
  if (!targetActor || typeof targetActor.createEmbeddedDocuments !== "function") return false;
  const oldIds = _iterEffects(targetActor)
    .filter(ef => ef && matchOldFn(ef) && (ef.id || ef._id))
    .map(ef => ef.id || ef._id);
  const payload = globalThis.foundry?.utils?.deepClone
    ? globalThis.foundry.utils.deepClone(aeData)
    : structuredClone(aeData);
  const created = await targetActor.createEmbeddedDocuments("ActiveEffect", [payload]);
  if (oldIds.length && typeof targetActor.deleteEmbeddedDocuments === "function") {
    await targetActor.deleteEmbeddedDocuments("ActiveEffect", oldIds);
  }
  return Boolean(Array.isArray(created) ? created.length : created);
}

async function _removeFaithEffectsByPredicate(casterActor, matchFn) {
  let removedCount = 0;
  const affectedActors = [];
  for (const actor of _collectOwnedWorldActors(casterActor)) {
    if (typeof actor.deleteEmbeddedDocuments !== "function") continue;
    const ids = _iterEffects(actor)
      .filter(ef => ef && matchFn(ef) && (ef.id || ef._id))
      .map(ef => ef.id || ef._id);
    if (!ids.length) continue;
    await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    removedCount += ids.length;
    affectedActors.push(actor.name || "");
  }
  return { removedCount, affectedActors };
}

async function _unsetActorFlag(actor, key) {
  if (!actor) return;
  if (typeof actor.unsetFlag === "function") {
    await actor.unsetFlag(FAITH_NS, key);
  } else if (typeof actor.update === "function") {
    await actor.update({ [`flags.${FAITH_NS}.-=${key}`]: null });
  }
}

/** Прекращает текущее поддерживаемое Чудо Веры и снимает его ActiveEffect со всех подконтрольных целей. */
export async function stopSustainedMiracle(actor, { silent = false } = {}) {
  if (!actor) return { ok: false, reason: "Персонаж не найден." };
  const prev = actor.getFlag?.(FAITH_NS, "sustainedMiracle") ?? actor.flags?.[FAITH_NS]?.sustainedMiracle ?? null;
  const { removedCount } = await _removeFaithEffectsByPredicate(actor, ef => {
    const fm = ef.flags?.[FAITH_NS]?.faithMiracle;
    return Boolean(fm?.sustained && (!fm.casterId || fm.casterId === actor.id));
  });
  if (prev) await _unsetActorFlag(actor, "sustainedMiracle");
  if (!prev && removedCount === 0) return { ok: false, reason: "Нет активного поддерживаемого Чуда Веры." };
  const name = String(prev?.name || "Чудо Веры");
  if (!silent && typeof globalThis.ChatMessage?.create === "function") {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark", "#e5c76b")}Поддержание Чуда прекращено</div>
        <div class="roll-threshold">Чудо Веры «<b>${esc(name)}</b>» завершено${removedCount ? ` (снято эффектов: <b>${removedCount}</b>)` : ""}.</div>
      </div>`
    }, chatMode()));
  }
  return { ok: true, name, removedCount };
}

/** Прекращает активную Молитву Воодушевления и снимает её ActiveEffect с подконтрольных целей. */
export async function stopActivePrayer(actor) {
  if (!actor) return { ok: false };
  const prev = actor.getFlag?.(FAITH_NS, "activePrayer") ?? actor.flags?.[FAITH_NS]?.activePrayer ?? null;
  const { removedCount } = await _removeFaithEffectsByPredicate(actor, ef => {
    const fp = ef.flags?.[FAITH_NS]?.faithPrayer;
    return Boolean(fp && (!fp.casterId || fp.casterId === actor.id));
  });
  if (prev) await _unsetActorFlag(actor, "activePrayer");
  return { ok: true, removedCount };
}

/** Сбрасывает лимит 1/сессию для «Отвращение Скверны» (только ГМ). */
export async function resetAbhorCorruption(actor) {
  if (!actor) return { ok: false };
  if (globalThis.game?.user && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.("Сбросить лимит сессии «Отвращение Скверны» может только ГМ.");
    return { ok: false, reason: "GM only" };
  }
  await _unsetActorFlag(actor, "abhorCorruptionUsed");
  globalThis.ui?.notifications?.info?.(`${actor.name}: лимит «Отвращение Скверны» (1/сессию) сброшен.`);
  return { ok: true };
}

/**
 * Активная трата Истинной Веры («Книга Трона» Revised, гл. VI, стр. 186):
 *  • "shieldOfSpirit"  — Щит Духа (1 Очко Веры → автоуспех против Страха/Порчи/Безумия);
 *  • "abhorCorruption" — Отвращение Скверны (1/сессию Реакцией за 2 Веры или 1 Вера + 1 Судьба);
 *  • "priceOfFlesh"    — Цена Плоти (1/жизнь при Cor 100 → Cor 90, предотвращает Падение).
 */
export async function spendTrueFaithAction(actor, kind, {
  paymentMode = "",
  sacrifice = "",
  interactive = true
} = {}) {
  if (!actor) return { ok: false, reason: "Персонаж не найден." };
  const sys = actor.system || {};
  const meta = TRUE_FAITH_SPENDS[kind];
  if (!meta) return { ok: false, reason: `Неизвестное действие Истинной Веры: ${kind}` };

  if (kind === "shieldOfSpirit") {
    const check = canSpendShieldOfSpirit(actor);
    if (!check.ok) {
      globalThis.ui?.notifications?.warn?.(check.reason);
      return { ok: false, reason: check.reason };
    }
    const faithVal = Math.max(0, Number(sys.faithPoints?.value) || 0);
    const faithMax = Number(sys.faithPoints?.max) || 3;
    const nextFaith = Math.max(0, faithVal - 1);
    await actor.update({ "system.faithPoints.value": nextFaith });
    if (typeof globalThis.ChatMessage?.create === "function") {
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark", "#e5c76b")}Истинная Вера: ${esc(meta.name)}</div>
          <div class="roll-threshold">Потрачено <b>1 Очко Веры</b> (осталось <b>${nextFaith}/${faithMax}</b>).</div>
          <div class="roll-outcome"><span class="roll-success">Автоматический успех против Страха, Порчи или Безумия!</span></div>
          <div class="roll-threshold">${esc(meta.summary)}</div>
        </div>`
      }, chatMode()));
    }
    return { ok: true, kind, faithRemaining: nextFaith };
  }

  if (kind === "abhorCorruption") {
    const check = canSpendAbhorCorruption(actor);
    if (!check.ok) {
      globalThis.ui?.notifications?.warn?.(check.reason);
      return { ok: false, reason: check.reason };
    }
    const opt2 = check.options.find(o => o.mode === "2faith");
    const opt11 = check.options.find(o => o.mode === "1faith1fate");
    let chosen = null;
    if (paymentMode === "2faith" || paymentMode === "1faith1fate") {
      const req = check.options.find(o => o.mode === paymentMode);
      if (!req?.ok) {
        const msg = "Выбранный способ оплаты «Отвращения Скверны» недоступен.";
        globalThis.ui?.notifications?.warn?.(msg);
        return { ok: false, reason: msg };
      }
      chosen = req;
    } else if (interactive && opt2?.ok && opt11?.ok && typeof globalThis.foundry?.applications?.api?.DialogV2?.wait === "function") {
      const picked = await foundry.applications.api.DialogV2.wait({
        window: { title: "Отвращение Скверны (Реакция · 1/сессию)", icon: "fa-solid fa-shield-halved" },
        classes: ["warhammer-dbc"],
        rejectClose: false,
        content: "<p>Выберите способ оплаты Реакции <b>«Отвращение Скверны»</b> (игнорировать психосилу или демоническую способность до конца Раунда):</p>",
        buttons: [
          { action: "2faith", label: "2 Очка Веры", default: true },
          { action: "1faith1fate", label: "1 Очко Веры + 1 Очко Судьбы" }
        ]
      });
      if (!picked) return { ok: false, cancelled: true };
      chosen = check.options.find(o => o.mode === picked) || check.defaultCost;
    } else {
      chosen = check.defaultCost;
    }
    const faithVal = Math.max(0, Number(sys.faithPoints?.value) || 0);
    const faithMax = Number(sys.faithPoints?.max) || 3;
    const fateVal = Math.max(0, Number(sys.fate?.value) || 0);
    const fateMax = Number(sys.fate?.max) || 0;
    const nextFaith = Math.max(0, faithVal - chosen.faith);
    const nextFate = Math.max(0, fateVal - chosen.fate);
    const upd = {
      "system.faithPoints.value": nextFaith,
      [`flags.${FAITH_NS}.abhorCorruptionUsed`]: true
    };
    if (chosen.fate > 0) upd["system.fate.value"] = nextFate;
    await actor.update(upd);
    const costDesc = chosen.fate > 0
      ? `<b>1 Очко Веры</b> (осталось ${nextFaith}/${faithMax}) и <b>1 Очко Судьбы</b> (осталось ${nextFate}/${fateMax})`
      : `<b>2 Очка Веры</b> (осталось ${nextFaith}/${faithMax})`;
    if (typeof globalThis.ChatMessage?.create === "function") {
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark", "#e5c76b")}Истинная Вера: ${esc(meta.name)}</div>
          <div class="roll-threshold">Реакция (1/сессию) · потрачено ${costDesc}.</div>
          <div class="roll-outcome"><span class="roll-success">Психосила или демоническая способность игнорируется до конца Раунда!</span></div>
          <div class="roll-threshold">${esc(meta.summary)}</div>
        </div>`
      }, chatMode()));
    }
    return { ok: true, kind, cost: chosen, faithRemaining: nextFaith, fateRemaining: nextFate };
  }

  if (kind === "priceOfFlesh") {
    const check = canSpendPriceOfFlesh(actor);
    if (!check.ok) {
      globalThis.ui?.notifications?.warn?.(check.reason);
      return { ok: false, reason: check.reason };
    }
    let sacText = String(sacrifice || "").trim();
    if (!sacText && interactive && typeof globalThis.foundry?.applications?.api?.DialogV2?.wait === "function") {
      const res = await foundry.applications.api.DialogV2.wait({
        window: { title: "Цена Плоти (1 раз за жизнь · Cor 100 → 90)", icon: "fa-solid fa-skull" },
        classes: ["warhammer-dbc"],
        rejectClose: false,
        content: `<p>Вы на грани Падения (Порча <b>${check.corruption}</b>). Пожертвуйте частью тела или органом, чтобы снизить Порчу до <b>${check.nextCorruption}</b> и избежать Падения (доступно 1 раз за жизнь).</p>
          <label>Чем жертвует персонаж:<input type="text" id="wh-price-flesh-sac" placeholder="Например: глаз, кисть руки, лёгкое..." style="width:100%;margin-top:4px;"/></label>`,
        buttons: [
          {
            action: "confirm",
            label: "Заплатить Цену Плоти",
            default: true,
            callback: (_ev, _btn, dlg) => {
              const el = dlg?.element?.querySelector?.("#wh-price-flesh-sac");
              return String(el?.value || "").trim() || "часть тела / орган";
            }
          },
          { action: "cancel", label: "Отмена" }
        ]
      });
      if (!res || res === "cancel") return { ok: false, cancelled: true };
      sacText = String(res);
    }
    if (!sacText) sacText = "часть тела / орган";
    await actor.update({
      "system.corruption.value": check.nextCorruption,
      [`flags.${FAITH_NS}.priceOfFleshUsed`]: true,
      [`flags.${FAITH_NS}.priceOfFleshSacrifice`]: sacText
    });
    if (typeof globalThis.ChatMessage?.create === "function") {
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark", "#e5c76b")}Истинная Вера: ${esc(meta.name)}</div>
          <div class="roll-outcome"><span class="roll-success">Падение предотвращено! Порча снижена: <b>${check.corruption} → ${check.nextCorruption}</b></span></div>
          <div class="roll-threshold">Жертва плоти (1/жизнь): <b>${esc(sacText)}</b>.</div>
          <div class="roll-threshold">${esc(meta.summary)}</div>
        </div>`
      }, chatMode()));
    }
    return { ok: true, kind, beforeCorruption: check.corruption, nextCorruption: check.nextCorruption, sacrifice: sacText };
  }

  return { ok: false, reason: "Неизвестное действие." };
}

/** Принадлежит ли персонаж Ордену Эбенового Кубка («Древнейший Орден»). */
export function isEbonChaliceActor(actor) {
  if (!actor) return false;
  if (/Эбенового Кубка|Ebon Chalice/i.test(String(actor.system?.loyalAffil || ""))) return true;
  const rawItems = actor.items;
  const items = Array.isArray(rawItems)
    ? rawItems
    : (Array.isArray(rawItems?.contents) ? rawItems.contents : [...(rawItems?.values?.() ?? rawItems ?? [])]);
  return items.some(i => i?.type === "trait" && /Древнейший Орден|Эбенового Кубка|Ebon Chalice/i.test(String(i.name || "")));
}

/**
 * Бонус эффекта Молитвы Воодушевления (Книга Трона Revised, гл. VI / Орден Эбенового Кубка):
 * при Успехе (1+ СУ) Эбеновый Кубок даёт +5 сверх обычного бонуса Молитвы (+10 → +15, общий потолок +20),
 * НЕ добавляя +5 к самому броску чтения Молитвы.
 */
export function computePrayerEffectBonus(actor, { baseBonus = 10, success = true } = {}) {
  const base = Math.max(0, Number(baseBonus) || 0);
  const ebonBonus = (success && isEbonChaliceActor(actor)) ? 5 : 0;
  const total = Math.min(20, base + ebonBonus);
  return { base, ebonBonus, total };
}

export class PowerMixin {
  /** Применение Силы навигатора: простой тест характеристики (без Феноменов/Прорывов). */
  async _activateNavigatorPower(item) {
    const sys     = item.system;
    const blocker = navigatorBlockingPower(this.actor.items, item.id);
    if (blocker) {
      ui.notifications.warn("Сначала завершите поддержание силы «" + blocker.name + "».");
      return;
    }
    let age = 0;
    if (tracksInStars(item)) {
      const choice = await NavigatorDialog.prompt({
        title: "Следы среди звёзд",
        content: '<label>Давность следа в пределах P.b.<select id="track-age"><option value="0">Недели (+0)</option><option value="-10">Месяцы (−10)</option><option value="-30">Годы (−30)</option></select></label>',
        label: "Проверить",
        callback: html => html.find("#track-age").val()
      });
      if (choice == null) return;
      age = Number(choice);
    }
    const { charKey, abbr, mod, value:charVal, threshold } = navigatorTest(this.actor.system, item, age, this.actor.items);
    const fatigue = this._getFatiguePenalty(charKey);
    const eff = threshold + fatigue;

    const proximity = navigatorProximity(this.actor);
    let auto = false;
    if (proximity != null) {
      const choice = await NavigatorDialog.prompt({
        title: "Близость к варпу",
        content: '<label>Проверка силы<select id="nav-proximity"><option value="roll">Обычный бросок</option><option value="spend">Потратить 1 Очко Бесчестия · Успехов ' + proximity + '</option></select></label>',
        label: "Применить", callback: html => html.find("#nav-proximity").val()
      });
      if (choice == null) return;
      auto = choice === "spend";
      if (auto) {
        if (!(this.actor.system.fate?.value > 0)) return ui.notifications.warn("Нет Очков Бесчестия.");
        await this._ipChange(-1);
      }
    }
    const roll = auto ? null : await new Roll("1d100").evaluate();
    const rv = roll?.total;
    // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал; Unnatural — +½X Успехов.
    const _t      = auto ? {success:true, deg:proximity} : evalTest(rv, eff, testOpts(this.actor, charKey));
    const success = _t.success;
    const deg     = _t.deg;
    const rollMode = chatMode();
    const allRolls = roll ? [roll] : [];
    const navGrade = sys.grade || "novice";
    const navEv = success ? evaluateNavigatorPowerEffect(item, { grade: navGrade, dos: Math.max(1, deg), actor: this.actor }) : null;
    const fatigueGain = navigatorFatigue(item, success, deg, { grade: navGrade, actor: this.actor });
    const navDmgFormula = (navEv?.damage && !/^[+-]/.test(navEv.damage)) ? navEv.damage : (sys.damage || "");
    const navProps = Array.isArray(navEv?.weaponProps) ? navEv.weaponProps : [];

    // Урон (если задан и сила сработала)
    let dmgSection = "";
    if (success && navDmgFormula) {
      const chars = this.actor.system.characteristics;
      const f = _resolveCharFormula(String(navDmgFormula), chars, this.actor.system.corruptionBonus ?? 0);
      try {
        const dmgRoll = await new Roll(f).evaluate();
        allRolls.push(dmgRoll);
        const dmgType = navEv?.damageType || sys.damageType || "energy";
        const dt  = DAMAGE_TYPES[dmgType] || dmgType;
        const pen = navEv?.penetration ?? sys.penetration ?? 0;
        const warpAttr = navProps.includes("warpWeapon") ? ' data-warp-soak="1"' : "";
        const taintAttr = navProps.includes("tainted") ? ' data-tainted="1"' : "";
        const propsAttr = navProps.length ? ` data-weapon-props="${esc(navProps.join(","))}"` : "";
        dmgSection = `<div class="roll-damage-section"><div class="roll-damage-label">Урон (${esc(dt)}, Проб. ${pen}): <b>${dmgRoll.total}</b></div><button class="wh-apply-dmg-btn" type="button" data-damage="${dmgRoll.total}" data-penetration="${pen}" data-damage-type="${esc(dmgType)}" data-hit-location="Торс" data-weapon-name="${esc(item.name)}" data-attacker="${esc(this.actor.name)}"${warpAttr}${taintAttr}${propsAttr}>Применить урон: ${dmgRoll.total} → Торс</button></div>`;
      } catch (e) { ui.notifications.warn(`Не удалось бросить урон: ${navDmgFormula}`); console.error(e); }
    }

    const navTargetUuids = [...(globalThis.game?.user?.targets ?? [])]
      .map(t => t?.document?.uuid || t?.actor?.uuid || "")
      .filter(Boolean);
    const navActionsHtml = success
      ? buildNavigatorActionButtonsHtml(item, {
          actor: this.actor, grade: navGrade, evalRes: navEv,
          casterUuid: this.actor.uuid || "", casterDeg: deg, casterThreshold: eff, dos: deg,
          targetUuids: navTargetUuids
        })
      : "";
    const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark","#8b78ff")}Сила навигатора: ${esc(item.name)}</div>
          ${sys.powerKind ? `<div class="roll-threshold" style="font-size:0.85em;">${esc(sys.powerKind)}</div>` : ""}
          <div class="roll-threshold">
            ${esc(abbr)}: <b>${charVal}</b>${mod ? ` ${mod >= 0 ? "+" : ""}${mod}` : ""}${fatigue ? ` 😓 ${fatigue}` : ""} → Порог: <b>${eff}</b>${sys.opposed ? " <span style='font-size:0.85em;'>(встречный — цель бросает свою хар-ку)</span>" : ""}
          </div>
          ${sys.range ? `<div class="roll-threshold" style="font-size:0.85em;">Дальность: <b>${esc(sys.range)}</b></div>` : ""}
          <div class="roll-dice">${auto ? "Близость к варпу · −1 Очко Бесчестия" : `Бросок: <b>${rv}</b>`}</div>
          <div class="roll-outcome">
            ${success
              ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
              : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`}
          </div>
          ${dmgSection}
          ${navActionsHtml}
          ${fatigueGain ? `<div class="roll-threshold">Усталость навигатора +${fatigueGain}</div>` : ""}
          ${sys.effect ? `<div class="roll-threshold">${esc(sys.effect)}</div>` : ""}
          <div class="roll-threshold" style="font-size:0.78em;color:var(--cog-phos-dim, #9fc2b0);">Навигатор не бросает по таблицам Феноменов и Прорывов Варпа.</div>
          <details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${dice}</details>
        </div>`,
      rolls: allRolls,
      sound: CONFIG.sounds.dice
    }, rollMode));
    if (fatigueGain) await this._addFatigue(fatigueGain);
  }

  // ── Генерация Когниции/Энергии от имплантов Кибернетики Механикум ──────────
  async _techGenResource(item, { res, amount, fromCognition }) {
    if (!item) return;
    const QL   = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };
    const q    = item.system.quality || "common";
    const sys  = this.actor.system;
    const cog  = sys.cognition || { value: 0, max: 0 };
    const en   = sys.energy    || { value: 0, max: 0, maxTotal: 0 };
    const enMax = en.maxTotal ?? en.max ?? 0;
    const src  = item.name.split("/")[0].trim();
    const upd  = {};
    let msg = "";

    if (fromCognition > 0) {
      // Конверсия ⚙→⚡ (Двигатель Холодного Синтеза). Цена по Качеству.
      const ratio  = (q === "poor" || q === "good") ? 4 : 3; // ⚙ за 1⚡
      const gained = Math.floor((cog.value || 0) / ratio);
      const room   = Math.max(0, enMax - (en.value || 0));
      const gain   = Math.min(gained, room);
      if (gain <= 0) {
        ui.notifications.warn(room <= 0 ? "Катушка Потенции уже заполнена." : `Недостаточно Когниции (нужно ${ratio}⚙ на 1⚡).`);
        return;
      }
      const spend = gain * ratio;
      upd["system.cognition.value"] = Math.max(0, (cog.value || 0) - spend);
      upd["system.energy.value"]    = Math.min(enMax, (en.value || 0) + gain);
      msg = `${src}: −${spend} ⚙ → +${gain} ⚡ (${ratio}⚙/1⚡, ${QL[q]})`;
    } else if (res === "energy") {
      const room = Math.max(0, enMax - (en.value || 0));
      const gain = Math.min(amount, room);
      if (gain <= 0) { ui.notifications.warn("Катушка Потенции уже заполнена."); return; }
      upd["system.energy.value"] = (en.value || 0) + gain;
      msg = `${src}: +${gain} ⚡`;
    } else {
      const gain = Math.min(amount, Math.max(0, (cog.max || 0) - (cog.value || 0)));
      if (gain <= 0) { ui.notifications.warn("Когниция уже на максимуме."); return; }
      upd["system.cognition.value"] = (cog.value || 0) + gain;
      msg = `${src}: +${gain} ⚙`;
    }
    await this.actor.update(upd);
    const pretty = esc(msg).replace(/⚙/g, techIcon("cognition")).replace(/⚡/g, techIcon("energy"));
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${techIcon("energy")} Энергосистема Механикум</div><div class="roll-threshold">${pretty}</div></div>`
    }, chatMode()));
  }

  /** Прекратить поддерживаемое Чудо Веры (делегирует в stopSustainedMiracle). */
  async _stopSustainedMiracle(opts = {}) {
    return stopSustainedMiracle(this.actor, opts);
  }

  /** Выполнить активную трату Истинной Веры (Щит Духа / Отвращение Скверны / Цена Плоти). */
  async _spendTrueFaithAction(kind, opts = {}) {
    return spendTrueFaithAction(this.actor, kind, opts);
  }

  /** Чудо Веры (Книга Трона Revised, гл. VI): 3 Круга, приоритет Очков Веры, 1/13ч III Круг, Изменение (W.b), 1 бесплатное/сцену. */
  async _activateFaithMiracle(item) {
    const sys = this.actor.system;
    if (item?.system?.specialization !== "Чудо Веры") return;
    if (!sys.hasTrueFaith) {
      ui.notifications.warn("Для Чуда Веры нужен трейт True Faith / Истинная Вера.");
      return;
    }
    if (sys.possessed) {
      ui.notifications.warn("Одержимый персонаж не способен творить Чудеса Веры.");
      return;
    }
    if (this.actor.getFlag?.("warhammer-dbc", "faithLocked")) {
      ui.notifications.warn("Доступ к Чудесам Веры заблокирован Тяжким Прегрешением до искупления.");
      return;
    }
    if ((sys.corruption?.value || 0) > 20) {
      ui.notifications.warn("Молчание Трона: Чудеса Веры и Очки Веры недоступны при Порче выше 20.");
      return;
    }
    if (sys.conditions?.nullField) {
      ui.notifications.warn("Персонаж находится в нуль-поле или ауре Парии и не может творить Чудеса (поддерживаемые Чудеса, кроме Щита Веры, гаснут).");
      return;
    }
    const meta = miracleMetaByName(item.name);
    const spec = getFaithMiracleSpec(item.name);
    const circle = meta?.circle || spec?.circle || Number(item.system?.tier) || 1;
    const infTotal = Number(sys.characteristics?.inf?.total ?? sys.characteristics?.inf?.base) || 0;
    const xpSpent = Number(sys.experience?.spent) || 0;
    if (circle === 2 && infTotal < 30 && xpSpent < 3000) {
      ui.notifications.warn(`Чудо II Круга требует Inf 30+ или 3 000+ потраченного xp (сейчас Inf ${infTotal}, потрачено ${xpSpent} xp).`);
      return;
    }
    if (circle === 3 && infTotal < 50 && xpSpent < 6000) {
      ui.notifications.warn(`Чудо III Круга требует Inf 50+ или 6 000+ потраченного xp (сейчас Inf ${infTotal}, потрачено ${xpSpent} xp).`);
      return;
    }
    const cd13 = this.actor.getFlag?.("warhammer-dbc", "miracle13h") || {};
    if ((meta?.cooldown13h || spec?.cooldown13h) && cd13[item.id]) {
      const okCd = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Ограничение III Круга (1 раз в 13 часов)", icon: "fa-solid fa-hourglass-half" },
        classes: ["warhammer-dbc"], rejectClose: false,
        content: `<p>Чудо III Круга <b>${esc(item.name)}</b> уже применялось в этом 13-часовом окне. Прошло ли 13 игровых часов (сбросить ограничение и призвать)?</p>`
      });
      if (!okCd) return;
    }
    // Книга Трона, гл. VII: счёт Чудес к Почитанию (1/сцену), Чудотворец Живого Святого (3/сессию, макс. 1 бесплатное/сцену).
    const saint = await import("../../loyalists/saint.mjs").then(m => m.miracleHook(this.actor, item, { commit: false })).catch(() => ({ free: false, notes: [], count: true, sceneId: "no-scene", flagUpdates: {} }));
    const faithVal = Math.max(0, Number(sys.faithPoints?.value) || 0);
    const fateVal = Math.max(0, Number(sys.fate?.value) || 0);
    if (!saint.free && faithVal < 1 && fateVal < 1) {
      ui.notifications.warn("Недостаточно Очков Веры и Очков Судьбы: требуется 1 Очко Веры (приоритетно) или 1 Очко Судьбы.");
      return;
    }
    const mupd = { ...(saint.flagUpdates || {}) };
    if (saint.count) {
      mupd["system.saintMiracles"] = (Number(sys.saintMiracles) || 0) + 1;
      mupd["flags.warhammer-dbc.saintMiracleScene"] = saint.sceneId || canvas?.scene?.id || "no-scene";
    }
    let spentText = saint.freeSource === "actOfFaith"
      ? "Без траты ресурса (Акт Веры — 1 бесплатное/сцену)."
      : "Без траты ресурса (Чудотворец — 1 бесплатное/сцену).";
    if (!saint.free) {
      if (faithVal >= 1) {
        mupd["system.faithPoints.value"] = faithVal - 1;
        spentText = `Потрачено <b>1 Очко Веры</b> (осталось ${faithVal - 1}/${sys.faithPoints?.max ?? 3}).`;
      } else {
        mupd["system.fate.value"] = fateVal - 1;
        spentText = `Очки Веры исчерпаны — потрачено <b>1 Очко Судьбы</b> (осталось ${fateVal - 1}/${sys.fate?.max ?? 0}).`;
      }
    }
    if (meta?.cooldown13h || spec?.cooldown13h) {
      mupd[`flags.warhammer-dbc.miracle13h.${item.id}`] = Date.now();
    }
    const isSustained = Boolean(meta?.sustained || spec?.sustained);
    let replacedNote = "";
    if (isSustained) {
      const prevSust = this.actor.getFlag?.("warhammer-dbc", "sustainedMiracle");
      if (prevSust && prevSust.id !== item.id) {
        replacedNote = `Предыдущее поддерживаемое Чудо «${esc(prevSust.name)}» прекращено (макс. 1 поддерживаемое).`;
      }
      await _removeFaithEffectsByPredicate(this.actor, ef => {
        const fm = ef.flags?.[FAITH_NS]?.faithMiracle;
        return Boolean(fm?.sustained && (!fm.casterId || fm.casterId === this.actor.id));
      });
      mupd["flags.warhammer-dbc.sustainedMiracle"] = { id: item.id, name: item.name, key: spec?.key || "" };
    }
    await this.actor.update(mupd);

    const wb = Math.max(1, Number(sys.characteristics?.wp?.bonus) || 0);
    const hasDivMin = this.actor.items.some(i => i.type === "talent" && /^Divine Ministration|Божественное Служение/i.test(i.name));
    const baseTargets = wb * (hasDivMin ? 2 : 1);
    const alliesOnly = Boolean(meta?.alliesOnly || spec?.alliesOnly);
    const targetInfo = /Изменение\s*\(W\.b\)/i.test(meta?.meta || item.system.benefit || "") || spec?.targetType === "changeWb"
      ? (alliesOnly
        ? `Охват Изменение (W.b): до <b>${baseTargets}</b> союзников (только союзники${hasDivMin ? ", удвоено Divine Ministration" : ""}; +${wb} за доп. Очко Веры/Судьбы).`
        : `Охват Изменение (W.b): сам верующий + до <b>${Math.max(0, baseTargets - 1)}</b> союзников (итого ${baseTargets}${hasDivMin ? ", удвоено Divine Ministration" : ""}; +${wb} за доп. Очко Веры/Судьбы).`)
      : "";

    const allRolls = [];
    const actionBlocks = [];

    if (spec?.type === "attack" && spec.key === "purgeTheUnclean") {
      const atk = spec.attack;
      const dmgRoll = await new Roll(atk.damageFormula).evaluate();
      allRolls.push(dmgRoll);
      actionBlocks.push(`
        <div class="roll-damage-section">
          <div class="roll-damage-label">Очищающее пламя (${esc(atk.range)}, E(Fl), Проб. ${atk.penetration} · Flame (1d10), Sanctified, Spray): <b>${dmgRoll.total}</b></div>
          <div class="roll-threshold" style="font-size:0.84em;">Психическое Дыхание: без Феноменов и без заклинивания при броске «9».</div>
          <button class="wh-apply-dmg-btn" type="button"
            data-damage="${dmgRoll.total}" data-penetration="${atk.penetration}"
            data-damage-type="${esc(atk.damageType)}" data-subtype="${esc(atk.subtype)}"
            data-hit-location="Торс" data-weapon-name="${esc(item.name)}"
            data-attacker="${esc(this.actor.name)}" data-sanctified="1"
            data-ignore-hand-shield="1" data-template="1"
            data-weapon-props="${esc(atk.weaponProps)}">
            Применить урон: ${dmgRoll.total} E(Fl) · Pen ${atk.penetration} (Sanctified)
          </button>
          <button class="wh-wprop-apply-btn" type="button"
            data-wp-key="flame" data-wp-label="${esc(atk.flameTest.label)}"
            data-wp-condition="burning" data-wp-test-char="ag" data-wp-test-mod="0"
            data-wp-rating="${esc(atk.flameTest.rating)}" data-wp-damage="${esc(atk.flameTest.damage)}">
            Огонь (1d10) — тест Ag+0 или Горение
          </button>
        </div>`);
    } else if (spec?.type === "attack" && spec.key === "blindingRadiance") {
      const atk = spec.attack;
      const bt = atk.blindingTest;
      const corBtns = [];
      for (const tok of [...(globalThis.game?.user?.targets ?? [])]) {
        const tActor = tok?.actor ?? tok?.document?.actor ?? null;
        if (!tActor) continue;
        const corRes = computeBlindingRadianceCorruptionDamage(tActor);
        if (!corRes.affected) continue;
        corBtns.push(`
          <button class="wh-apply-dmg-btn" type="button"
            data-damage="${corRes.damage}" data-penetration="0"
            data-damage-type="energy" data-hit-location="Торс"
            data-weapon-name="${esc(item.name)} (Cor &gt; 20)"
            data-attacker="${esc(this.actor.name)}" data-sanctified="1"
            data-unsoakable="1" data-ignore-armor="1" data-ignore-shield="1" data-blast="5">
            ${esc(tActor.name)} (Cor ${corRes.corruption}): ${corRes.damage} непогл. E урона (Sanctified)
          </button>`);
      }
      actionBlocks.push(`
        <div class="roll-wprop-effects">
          <div class="roll-section-head">Взрыв (5), Ослепляющее (1), Sanctified <span class="roll-head-hint">— выберите токен цели</span></div>
          <button class="wh-wprop-apply-btn" type="button"
            data-wp-key="blinding" data-wp-label="${esc(bt.label)}"
            data-wp-condition="blinded" data-wp-test-char="per" data-wp-test-mod="-10"
            data-wp-level-per-dop="1" data-wp-odd-dop="1" data-wp-rounds="1" data-wp-rating="1"
            data-wp-ignore-blinding-immune="1">
            Ослепляющее (1) — тест Per−10 (обычные фотовизоры не спасают)
          </button>
          ${corBtns.length
            ? `<div class="roll-damage-section">${corBtns.join("")}</div>`
            : `<div class="roll-threshold" style="font-size:0.84em;">Цели в области Blast (5) с <b>Cor &gt; 20</b> дополнительно получают <b>Cor.b</b> непоглощаемого <b>E</b> урона (Sanctified).</div>`}
        </div>`);
    } else if (spec?.type === "aura" && Array.isArray(spec.auraTests)) {
      const auraBtns = spec.auraTests.map(at => `
        <button class="wh-wprop-apply-btn" type="button"
          data-wp-key="${esc(at.key)}" data-wp-label="${esc(at.label)}"
          data-wp-test-char="${esc(at.char)}" data-wp-test-mod="${at.mod}"
          data-wp-level-per-dop="1" data-wp-rounds="1">
          ${esc(at.shortLabel)}
        </button>`).join("");
      actionBlocks.push(`
        <div class="roll-wprop-effects">
          <div class="roll-section-head">Аура W.b×5 м — подавление Командования на Провалы раундов</div>
          ${auraBtns}
        </div>`);
    } else if (spec?.type === "buff") {
      let durationRounds = null;
      if (spec.durationFormula) {
        const durRoll = await new Roll(spec.durationFormula).evaluate();
        allRolls.push(durRoll);
        durationRounds = Math.max(1, Number(durRoll.total) || 2);
      }
      let healRoll = null;
      if (spec.instantHeal?.healFormula) {
        healRoll = await new Roll(spec.instantHeal.healFormula).evaluate();
        allRolls.push(healRoll);
      }

      const { owned, unowned } = _resolveFaithTargets(this.actor, {
        maxTargets: baseTargets,
        alliesOnly,
        includeSelf: !alliesOnly
      });

      const aeData = buildMiracleActiveEffectData(item, spec, {
        casterId: this.actor.id,
        casterName: this.actor.name,
        casterUuid: this.actor.uuid || "",
        durationRounds,
        combat: globalThis.game?.combat ?? null
      });

      const appliedNames = [];
      const instantNotes = [];
      for (const target of owned) {
        if (spec.instantCleanse) {
          const cUpd = {};
          for (const ck of (spec.instantCleanse.clearConditions || [])) {
            cUpd[`system.conditions.${ck}`] = false;
          }
          for (const [rk, rv] of Object.entries(spec.instantCleanse.resetFields || {})) {
            cUpd[`system.conditions.${rk}`] = rv;
          }
          if (Object.keys(cUpd).length && typeof target.update === "function") {
            await target.update(cUpd);
            instantNotes.push(`${esc(target.name)}: сняты Оглушение и Ступор`);
          }
        }
        if (spec.instantHeal && healRoll) {
          const curW = Number(target.system?.wounds?.value) || 0;
          const maxW = Number(target.system?.wounds?.max) || 0;
          const healAmt = Math.max(0, Number(healRoll.total) || 0);
          const nextW = maxW > 0 ? Math.min(maxW, curW + healAmt) : (curW + healAmt);
          const hUpd = {
            "system.wounds.critical": 0, "system.wounds.value": nextW,
            "flags.warhammer-dbc.piercingImpaled": [], "flags.warhammer-dbc.cripplingRating": 0,
            "flags.warhammer-dbc.cripplingDamageType": "", "flags.warhammer-dbc.cripplingLocation": ""
          };
          for (const ck of (spec.instantHeal.clearConditions || [])) {
            hUpd[`system.conditions.${ck}`] = false;
          }
          for (const [rk, rv] of Object.entries(spec.instantHeal.resetFields || {})) {
            hUpd[`system.conditions.${rk}`] = rv;
          }
          if (typeof target.update === "function") {
            await target.update(hUpd);
            instantNotes.push(`${esc(target.name)}: Крит → 0, +${healAmt} Ран (${curW} → ${nextW}${maxW ? `/${maxW}` : ""}), сняты Кровотечение/Crippling/Piercing/Оглушение/Ступор`);
          }
        }
        await _replaceActorFaithEffect(target, aeData, ef => ef.flags?.[FAITH_NS]?.faithMiracle?.key === spec.key);
        appliedNames.push(target.name || "Цель");
      }

      if (durationRounds) {
        actionBlocks.push(`<div class="roll-threshold">Длительность (${esc(spec.durationFormula)}): <b>${durationRounds}</b> раунд(ов). По окончании: <b>+${spec.fatigueOnEnd || 3} Усталости</b> (не снимается Чудесами до конца сцены).</div>`);
      }
      if (instantNotes.length) {
        actionBlocks.push(`<div class="roll-threshold">${instantNotes.join("<br>")}</div>`);
      }
      if (appliedNames.length) {
        actionBlocks.push(`<div class="roll-threshold">✨ Эффект наложен: <b>${esc(appliedNames.join(", "))}</b>.</div>`);
      } else if (alliesOnly && !unowned.length) {
        actionBlocks.push(`<div class="roll-threshold" style="color:var(--wh-warn, #f2b84b);">Отметьте союзные токены (T) перед призывом — это Чудо действует только на союзников (не на самого верующего).</div>`);
      }
      if (unowned.length) {
        actionBlocks.push(`<div class="roll-threshold" style="opacity:.9;">ГМ / владелец токена: примените эффект «<b>${esc(item.name)}</b>» к целям: <b>${esc(unowned.map(u => u.name || "Союзник").join(", "))}</b>.</div>`);
      }
      if (spec.dispelTest) {
        actionBlocks.push(`
          <div class="roll-wprop-effects">
            <div class="roll-section-head">Щит Веры — Развеивание не-атакующей психосилы (1× на силу, без Реакции)</div>
            <button class="wh-psy-oppose-btn" type="button"
              data-char="${esc(spec.dispelTest.char)}" data-mod="${spec.dispelTest.mod}"
              data-power="${esc(spec.dispelTest.label)}" data-is-psy="1" data-faith-dispel="1"
              data-deg="prompt" data-threshold="0" data-safe="1">
              Пройти встречный тест W+${spec.dispelTest.mod} (выберите цель или верующего)
            </button>
          </div>`);
      }
    }

    const diceHtml = allRolls.length
      ? `<details class="roll-dice-details"><summary>${rollIcon("chart", "#e5c76b")}Показать кубы</summary>${(await Promise.all(allRolls.map(r => r.render()))).join("")}</details>`
      : "";
    const circleRom = circle === 1 ? "I" : circle === 2 ? "II" : "III";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark", "#e5c76b")}Чудо Веры (${circleRom} Круг): ${esc(item.name)}</div>
        <div class="roll-threshold">${spentText} Это не психосила: PR, манифестация и Феномены не используются.</div>
        ${targetInfo ? `<div class="roll-threshold">${targetInfo}</div>` : ""}
        ${replacedNote ? `<div class="roll-threshold" style="opacity:.85">${replacedNote}</div>` : ""}
        ${actionBlocks.join("")}
        ${(saint.notes || []).filter(n => !/^Чудотворец/.test(n)).map(n => `<div class="roll-threshold" style="color:#e5c76b">${n}</div>`).join("")}
        <div class="roll-threshold">${esc(item.system.benefit || item.system.description || spec?.note || "")}</div>
        ${diceHtml}
      </div>`,
      ...(allRolls.length ? { rolls: allRolls, sound: CONFIG.sounds.dice } : {})
    }, chatMode()));
  }

  /** Молитва Воодушевления (Книга Трона Revised, гл. VI, стр. 189–191): Common Lore (Imperial Creed) (F или W)+0, потолок +20, 1/сцену. */
  async _activateFaithPrayer(item) {
    if (item?.system?.specialization !== "Молитва Воодушевления") return;
    const sys = this.actor.system;
    const lore = (sys.groupSkills?.commonLore || []).find(e =>
      /imperial creed|имперск(?:ий|ого)\s+(?:культ|вер)/i.test(String(e.specialty || "")));
    if (!lore) {
      ui.notifications.warn("Для чтения Молитвы нужен Common Lore (Imperial Creed).");
      return;
    }
    const sceneId = canvas?.scene?.id || "no-scene";
    const usedMap = this.actor.getFlag?.("warhammer-dbc", "prayerUsedScene") || {};
    if (usedMap[item.id] === sceneId) {
      const okRep = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Молитва уже звучала в этой сцене", icon: "fa-solid fa-church" },
        classes: ["warhammer-dbc"], rejectClose: false,
        content: `<p>Молитву <b>${esc(item.name)}</b> можно успешно применить не чаще 1 раза за сцену (либо она заблокирована после 3+ Провалов). Всё равно прочитать?</p>`
      });
      if (!okRep) return;
    }
    const tradition = sys.imperialFaith?.traditionKey || "";
    const missionary = tradition === "missionary";
    let charKey = "fel";
    if (!missionary) {
      const felV = Number(sys.characteristics?.fel?.total) || 0;
      const wpV = Number(sys.characteristics?.wp?.total) || 0;
      const pickChar = await foundry.applications.api.DialogV2.wait({
        window: { title: `Молитва: ${item.name}`, icon: "fa-solid fa-church" },
        classes: ["warhammer-dbc"], rejectClose: false,
        content: `<p>Выберите характеристику для теста <b>Common Lore (Imperial Creed) (F или W)+0</b> (Книга Трона Revised, стр. 190):</p>`,
        buttons: [
          { action: "fel", label: `Обаяние (F: ${felV})`, default: felV >= wpV },
          { action: "wp",  label: `Сила Воли (W: ${wpV})`, default: wpV > felV }
        ]
      });
      if (!pickChar) return;
      charKey = pickChar;
    }
    const rankBonus = { untrained: -20, knows: 0, trained: 10, veteran: 20, expert: 30, master: 40 }[lore.rank] ?? -20;
    const skillLabel = missionary
      ? "Charm (F · Миссионерский Путь)"
      : `Common Lore (Imperial Creed) (${charKey === "wp" ? "W" : "F"})+0`;
    const base = missionary
      ? (sys.skills?.charm?.total ?? ((sys.characteristics?.fel?.total ?? 0) - 20))
      : ((sys.characteristics?.[charKey]?.total ?? 0) + rankBonus);
    const fatigue = this._getFatiguePenalty(charKey);
    const hasSacredText = this.actor.items.some(i => /Священный Текст|Священное Писание|Sacred Text/i.test(i.name));
    // Миссионерский Путь (стр. 189): бонусы Священного Текста и церковных фокусов с Charm НЕ суммируются!
    const sacredMod = (!missionary && hasSacredText) ? 10 : 0;
    const isEbonChalice = isEbonChaliceActor(this.actor);
    const isHeavilyWounded = (Number(sys.wounds?.value) || 0) < Math.ceil((Number(sys.wounds?.max) || 1) / 2);
    const tookUnsoaked = Boolean(
      this.actor.getFlag?.(FAITH_NS, "tookUnsoakedCombatDamage")
      ?? this.actor.flags?.[FAITH_NS]?.tookUnsoakedCombatDamage
    );
    const martyrActive = tradition === "martyrdom" && (isHeavilyWounded || tookUnsoaked);
    const anathema = anathemaPrayer(this.actor, item, missionary);
    // Орден Эбенового Кубка (Древнейший Орден) усиливает бонус самой Молитвы на +5 при Успехе (не бросок чтения).
    const bonusSum = sacredMod + (anathema?.focus || 0);
    const extMod = Math.min(20, bonusSum);
    const threshold = base + fatigue + extMod;
    const test = await rollTest(threshold, testOpts(this.actor, charKey));
    const prayerFx = computePrayerEffectBonus(this.actor, { baseBonus: 10, success: test.success });
    const martyrBonus = (test.success && martyrActive) ? 5 : 0;
    const fb = sys.characteristics?.fel?.bonus || 0;
    const prevPrayerFlag = this.actor.getFlag?.(FAITH_NS, "activePrayer") ?? this.actor.flags?.[FAITH_NS]?.activePrayer ?? null;
    const prevPrayerSpec = prevPrayerFlag?.id ? getFaithPrayerSpec(this.actor.items?.get?.(prevPrayerFlag.id)?.name || prevPrayerFlag.name) : null;
    const shepherdAllies = (prevPrayerSpec?.key === "wordOfShepherd" && Number(prevPrayerFlag?.rounds) > 0) ? (prevPrayerSpec.extraAllies || 2) : 0;
    const shepherdMeters = (prevPrayerSpec?.key === "wordOfShepherd" && Number(prevPrayerFlag?.rounds) > 0) ? (prevPrayerSpec.extraVoiceMeters || 5) : 0;
    const baseAllies = Math.min(fb * 2, fb + Math.floor(test.deg / 2));
    const extraAllies = (tradition === "orthodoxy" ? 2 : 0) + shepherdAllies;
    const allies = test.success ? baseAllies + extraAllies : 0;
    const hasVox = this.actor.items.some(i => /Вокс|Vox|Лаудатор|Loud\s*Hailer/i.test(i.name));
    const voiceRange = hasVox ? "до 100 м (вокс / лаудатор)" : `${fb * 3 + shepherdMeters} м (голос${shepherdMeters ? `, вкл. +${shepherdMeters} м Слово Пастыря` : ""})`;
    const saint = tradition === "saints" && sys.imperialFaith?.patronSaint
      && this.actor.getFlag("warhammer-dbc", "faithSaintScene") !== sceneId;
    // Длительность: 1 + Успехи (макс. 5; Почитание Святых — до 6, стр. 190).
    const rounds = test.success ? Math.min(5, 1 + test.deg) + (saint ? 1 : 0) : 0;

    const appliedNames = [];
    const unownedNames = [];
    if (test.success) {
      const { owned, unowned } = _resolveFaithTargets(this.actor, { maxTargets: 1 + allies, alliesOnly: false, includeSelf: true });
      const allyUuids = owned.filter(t => t !== this.actor).map(t => t.uuid || t.id).filter(Boolean);
      const prayerCasterUuid = this.actor.uuid || "", prayerCasterId = this.actor.id || "";
      const fUpd = {
        "flags.warhammer-dbc.activePrayer": {
          id: item.id, name: item.name, rounds, allies, allyUuids, prayerCasterUuid, prayerCasterId,
          effectBonus: prayerFx.total, ebonBonus: prayerFx.ebonBonus, martyrBonus
        },
        [`flags.warhammer-dbc.prayerUsedScene.${item.id}`]: sceneId
      };
      if (saint) fUpd["flags.warhammer-dbc.faithSaintScene"] = sceneId;
      await this.actor.update(fUpd);

      const prayerAeData = buildPrayerActiveEffectData(item, {
        rounds, effectBonus: prayerFx.total, ebonBonus: prayerFx.ebonBonus, martyrBonus,
        casterId: prayerCasterId, casterName: this.actor.name, casterUuid: prayerCasterUuid,
        combat: globalThis.game?.combat ?? null
      });
      if (prayerAeData?.flags?.[FAITH_NS]?.faithPrayer) {
        Object.assign(prayerAeData.flags[FAITH_NS].faithPrayer, { prayerCasterUuid, prayerCasterId });
      }
      for (const target of owned) {
        const applied = await _replaceActorFaithEffect(target, prayerAeData, ef => Boolean(ef.flags?.[FAITH_NS]?.faithPrayer));
        if (applied) appliedNames.push(target.name || "Цель");
      }
      for (const u of unowned) unownedNames.push(u.name || "Союзник");
    } else if (test.deg >= 3) {
      await this.actor.update({ [`flags.warhammer-dbc.prayerUsedScene.${item.id}`]: sceneId });
    }
    const actionNote = anathema ? '<div class="roll-threshold">Торжественная Анафема · <b>полудействие</b></div>'
      : tradition === "crusade" && /Гимн Крестового Похода/i.test(item.name)
      ? `<div class="roll-threshold">Путь Крестового Похода: чтение занимает <b>полудействие</b>.</div>` : "";
    const ebonNote = (test.success && isEbonChalice)
      ? `<div class="roll-threshold">Орден Эбенового Кубка (Древнейший Орден): при Успехе бонус Молитвы усилен на <b>+${prayerFx.ebonBonus}</b> (итого <b>+${prayerFx.total}</b>, в пределах потолка +20).</div>` : "";
    const martyrReason = isHeavilyWounded ? "тяжело ранен" : "получен непоглощённый урон в бою";
    const martyrNote = (test.success && martyrActive)
      ? `<div class="roll-threshold">Культ Мученичества (${martyrReason}): дополнительно <b>+5</b> союзникам к Морали и Страху от Молитвы (итого <b>+${Math.min(20, prayerFx.total + martyrBonus)}</b>, потолок +20).</div>` : "";
    const appliedHtml = appliedNames.length
      ? `<div class="roll-threshold">✨ Эффект Молитвы наложен: <b>${esc(appliedNames.join(", "))}</b> (старая Молитва заменена).</div>` : "";
    const unownedHtml = unownedNames.length
      ? `<div class="roll-threshold" style="opacity:.9;">ГМ / владелец токена: примените Молитву «<b>${esc(item.name)}</b>» к целям: <b>${esc(unownedNames.join(", "))}</b>.</div>` : "";
    const dice = await test.roll.render();
    const modsDesc = [
      sacredMod ? `Священный Текст +${sacredMod}` : "",
      anathema?.focus ? "Символический фокус +" + anathema.focus : "",
      bonusSum > 20 ? "потолок +20" : "",
      fatigue ? `Усталость ${fatigue}` : ""
    ].filter(Boolean).join(" · ");
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flags: { "warhammer-dbc": { charKey, testMeta: { threshold, charKey } } },
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("chart", "#e5c76b")}Молитва: ${esc(item.name)}</div>
        ${item.system.notes ? `<div class="roll-threshold"><i>${esc(item.system.notes)}</i></div>` : ""}
        <div class="roll-threshold">${skillLabel}${modsDesc ? ` · ${modsDesc}` : ""} → Предел <b>${threshold}</b>; бросок <b>${test.roll.total}</b></div>
        <div class="roll-outcome">${test.success
          ? `<span class="roll-success">Успех — ${test.deg} ${_degWord(test.deg)}</span>`
          : `<span class="roll-failure">Провал — ${test.deg} ${_degWord(test.deg)}</span>`}</div>
        ${testNotes(test)}${actionNote}${ebonNote}${martyrNote}${appliedHtml}${unownedHtml}
        ${test.success
          ? `<div class="roll-threshold">Цели (${voiceRange}): читающий и до <b>${allies}</b> союзников (F.b ${fb} + ⌊Усп./2⌋, кап F.b×2 = ${fb * 2}${tradition === "orthodoxy" ? " + 2 Ортодоксия" : ""}${shepherdAllies ? ` + ${shepherdAllies} Слово Пастыря` : ""}). Длительность: <b>${rounds}</b> раунд(ов)${saint ? `, вкл. +1 от покровителя «${esc(sys.imperialFaith.patronSaint)}»` : ""}.</div><div class="roll-threshold">${esc(item.system.benefit || "")}</div>`
          : `<div class="roll-threshold">Эффекта нет.${test.deg >= 3 ? " При 3+ Провалах эту Молитву нельзя повторить до конца сцены." : ""}</div>`}
        <details class="roll-dice-details"><summary>Показать кубы</summary>${dice}</details>
      </div>`,
      rolls: test.rolls,
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  // ── Применение препарата ──────────────────────────────────────────────────
}
