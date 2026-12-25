// module/sheets/character/powers-faith.mjs — Истинная Вера, траты Очков Веры и Молитвы Воодушевления.
import { rollIcon } from "../../constants/roll-icons.mjs";
import { rollTest, testNotes, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { anathemaPrayer } from "../../elite/loyal-rules.mjs";
import {
  FAITH_NS,
  getFaithPrayerSpec,
  buildPrayerActiveEffectData,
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
export function _resolveFaithTargets(casterActor, { maxTargets = 1, alliesOnly = false, includeSelf = true } = {}) {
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

export async function _replaceActorFaithEffect(targetActor, aeData, matchOldFn) {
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

export async function _removeFaithEffectsByPredicate(casterActor, matchFn) {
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

/** Молитва Воодушевления (Книга Трона Revised, гл. VI, стр. 189–191): Common Lore (Imperial Creed) (F или W)+0, потолок +20, 1/сцену. */
export async function activateFaithPrayer(sheet, item) {
  if (item?.system?.specialization !== "Молитва Воодушевления") return;
  const sys = sheet.actor.system;
  const lore = (sys.groupSkills?.commonLore || []).find(e =>
    /imperial creed|имперск(?:ий|ого)\s+(?:культ|вер)/i.test(String(e.specialty || "")));
  if (!lore) {
    ui.notifications.warn("Для чтения Молитвы нужен Common Lore (Imperial Creed).");
    return;
  }
  const sceneId = canvas?.scene?.id || "no-scene";
  const usedMap = sheet.actor.getFlag?.("warhammer-dbc", "prayerUsedScene") || {};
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
  const fatigue = sheet._getFatiguePenalty(charKey);
  const hasSacredText = sheet.actor.items.some(i => /Священный Текст|Священное Писание|Sacred Text/i.test(i.name));
  // Миссионерский Путь (стр. 189): бонусы Священного Текста и церковных фокусов с Charm НЕ суммируются!
  const sacredMod = (!missionary && hasSacredText) ? 10 : 0;
  const isEbonChalice = isEbonChaliceActor(sheet.actor);
  const isHeavilyWounded = (Number(sys.wounds?.value) || 0) < Math.ceil((Number(sys.wounds?.max) || 1) / 2);
  const tookUnsoaked = Boolean(
    sheet.actor.getFlag?.(FAITH_NS, "tookUnsoakedCombatDamage")
    ?? sheet.actor.flags?.[FAITH_NS]?.tookUnsoakedCombatDamage
  );
  const martyrActive = tradition === "martyrdom" && (isHeavilyWounded || tookUnsoaked);
  const anathema = anathemaPrayer(sheet.actor, item, missionary);
  // Орден Эбенового Кубка (Древнейший Орден) усиливает бонус самой Молитвы на +5 при Успехе (не бросок чтения).
  const bonusSum = sacredMod + (anathema?.focus || 0);
  const extMod = Math.min(20, bonusSum);
  const threshold = base + fatigue + extMod;
  const test = await rollTest(threshold, testOpts(sheet.actor, charKey));
  const prayerFx = computePrayerEffectBonus(sheet.actor, { baseBonus: 10, success: test.success });
  const martyrBonus = (test.success && martyrActive) ? 5 : 0;
  const fb = sys.characteristics?.fel?.bonus || 0;
  const prevPrayerFlag = sheet.actor.getFlag?.(FAITH_NS, "activePrayer") ?? sheet.actor.flags?.[FAITH_NS]?.activePrayer ?? null;
  const prevPrayerSpec = prevPrayerFlag?.id ? getFaithPrayerSpec(sheet.actor.items?.get?.(prevPrayerFlag.id)?.name || prevPrayerFlag.name) : null;
  const shepherdAllies = (prevPrayerSpec?.key === "wordOfShepherd" && Number(prevPrayerFlag?.rounds) > 0) ? (prevPrayerSpec.extraAllies || 2) : 0;
  const shepherdMeters = (prevPrayerSpec?.key === "wordOfShepherd" && Number(prevPrayerFlag?.rounds) > 0) ? (prevPrayerSpec.extraVoiceMeters || 5) : 0;
  const baseAllies = Math.min(fb * 2, fb + Math.floor(test.deg / 2));
  const extraAllies = (tradition === "orthodoxy" ? 2 : 0) + shepherdAllies;
  const allies = test.success ? baseAllies + extraAllies : 0;
  const hasVox = sheet.actor.items.some(i => /Вокс|Vox|Лаудатор|Loud\s*Hailer/i.test(i.name));
  const voiceRange = hasVox ? "до 100 м (вокс / лаудатор)" : `${fb * 3 + shepherdMeters} м (голос${shepherdMeters ? `, вкл. +${shepherdMeters} м Слово Пастыря` : ""})`;
  const saint = tradition === "saints" && sys.imperialFaith?.patronSaint
    && sheet.actor.getFlag("warhammer-dbc", "faithSaintScene") !== sceneId;
  // Длительность: 1 + Успехи (макс. 5; Почитание Святых — до 6, стр. 190).
  const rounds = test.success ? Math.min(5, 1 + test.deg) + (saint ? 1 : 0) : 0;

  const appliedNames = [];
  const unownedNames = [];
  if (test.success) {
    const { owned, unowned } = _resolveFaithTargets(sheet.actor, { maxTargets: 1 + allies, alliesOnly: false, includeSelf: true });
    const allyUuids = owned.filter(t => t !== sheet.actor).map(t => t.uuid || t.id).filter(Boolean);
    const prayerCasterUuid = sheet.actor.uuid || "", prayerCasterId = sheet.actor.id || "";
    const fUpd = {
      "flags.warhammer-dbc.activePrayer": {
        id: item.id, name: item.name, rounds, allies, allyUuids, prayerCasterUuid, prayerCasterId,
        effectBonus: prayerFx.total, ebonBonus: prayerFx.ebonBonus, martyrBonus
      },
      [`flags.warhammer-dbc.prayerUsedScene.${item.id}`]: sceneId
    };
    if (saint) fUpd["flags.warhammer-dbc.faithSaintScene"] = sceneId;
    await sheet.actor.update(fUpd);

    const prayerAeData = buildPrayerActiveEffectData(item, {
      rounds, effectBonus: prayerFx.total, ebonBonus: prayerFx.ebonBonus, martyrBonus,
      casterId: prayerCasterId, casterName: sheet.actor.name, casterUuid: prayerCasterUuid,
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
    await sheet.actor.update({ [`flags.warhammer-dbc.prayerUsedScene.${item.id}`]: sceneId });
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
    speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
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
