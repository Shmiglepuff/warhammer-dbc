// module/hooks/weapon-prop-effects.mjs
// Применение эффектов особых свойств оружия (Оглушающее, Ослепляющее, Грав, Моносеть, Вибро и т.д.).

import { CONDITION_LEVEL_FIELD }   from "../combat/weapon-properties.mjs";
import { applyDamageToToken }      from "../combat/damage.mjs";
import { evaluateFatiguePenalty }  from "../automation/combat/reaction-tracker.mjs";
import { rollIcon }                from "../constants/roll-icons.mjs";
import { evalTest, testOpts }      from "../helpers/test.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { physiology }              from "../helpers/physiology.mjs";
import { esc }                     from "../helpers/html.mjs";
import { sendGmRequest, registerGmRequestHandler, installGmRelay, isPlainObject } from "../helpers/socket-auth.mjs";

const ALLOWED_WPROP_CONDS = new Set([
  "stunned", "blinded", "burning", "radiation", "bleeding", "fatigued",
  "haemorrhaging", "poisoned", "pinned", "hallucinogenic", "prone", "helpless", "stupor"
]);
const SAFE_BURN_FORMULA_RE = /^\d{1,2}d\d{1,2}(?:\s*[+-]\s*\d{1,3})?$/i;

let _wpropRelayReady = false;

function _hasOwnerPerm(doc, user) {
  if (!doc || !user) return false;
  if (typeof doc.testUserPermission === "function") return !!doc.testUserPermission(user, "OWNER");
  return (doc.ownership?.[user.id] ?? doc.ownership?.default ?? 0) >= 3;
}

function _resolveRequestScene(token, requester) {
  if (token?.parent?.tokens) return token.parent;
  const viewed = requester?.viewedScene ? globalThis.game?.scenes?.get?.(requester.viewedScene) : null;
  const viewedAllowed = Boolean(viewed && (viewed.active || viewed.testUserPermission?.(requester, "OBSERVER")));
  return (viewedAllowed ? viewed : null)
    ?? globalThis.canvas?.scene
    ?? globalThis.game?.scenes?.active
    ?? null;
}

function _isVisibleOnSceneOrCombat(actor, token, scene = null) {
  if (!actor) return false;
  if (token?.hidden === true || actor.hidden === true || actor.token?.hidden === true) return false;
  const effScene = scene ?? (token?.parent?.tokens ? token.parent : (globalThis.canvas?.scene ?? globalThis.game?.scenes?.active ?? null));
  const combat = globalThis.game?.combat ?? null;
  if (!effScene && !combat) return true;
  for (const t of (effScene?.tokens ?? [])) {
    if (!t || t.hidden) continue;
    if (token && (t === token || (t.uuid && t.uuid === token.uuid))) return true;
    if (actor.id && (t.actor?.id === actor.id || t.actorId === actor.id)) return true;
  }
  for (const c of (combat?.combatants ?? [])) {
    if (!c || c.hidden || c.token?.hidden) continue;
    if (actor.id && (c.actor?.id === actor.id || c.actorId === actor.id)) return true;
  }
  return false;
}

function _sanitizeConditionPatch(rawPatch, actor) {
  if (!isPlainObject(rawPatch)) return {};
  const clean = {};
  for (const [k, v] of Object.entries(rawPatch)) {
    if (k === "system.fatigue.value") {
      const n = Number(v);
      if (Number.isFinite(n)) {
        const cur = Number(actor?.system?.fatigue?.value) || 0;
        const clamped = Math.max(cur, Math.min(100, Math.min(cur + 20, Math.round(n))));
        clean[k] = clamped;
        if (clamped > 0) clean["system.conditions.fatigued"] = true;
        const thr = Number(actor?.system?.fatigue?.max)
          || ((Number(actor?.system?.characteristics?.t?.bonus) || 0) + (Number(actor?.system?.characteristics?.wp?.bonus) || 0));
        if (thr > 0 && clamped >= thr) clean["system.conditions.unconscious"] = true;
      }
      continue;
    }
    if (k.startsWith("system.conditions.")) {
      const field = k.slice("system.conditions.".length);
      if (ALLOWED_WPROP_CONDS.has(field)) {
        clean[k] = Boolean(v);
        continue;
      }
      if (Object.values(CONDITION_LEVEL_FIELD).includes(field)) {
        const n = Number(v);
        if (Number.isFinite(n)) {
          const cur = Number(actor?.system?.conditions?.[field]) || 0;
          clean[k] = Math.max(cur, Math.max(0, Math.min(50, Math.round(n))));
        }
      }
    } else if (k === "flags.warhammer-dbc.burningFormula" && typeof v === "string" && SAFE_BURN_FORMULA_RE.test(v.trim())) {
      clean[k] = v.trim();
    }
  }
  return clean;
}

export function registerWeaponPropRelay() {
  if (_wpropRelayReady) return;
  _wpropRelayReady = true;
  installGmRelay();
  registerGmRequestHandler("whWeaponPropEffect", async (msg, requester) => {
    if (!requester || typeof msg?.targetUuid !== "string" || !msg.targetUuid) return;
    const doc = typeof globalThis.fromUuid === "function" ? await fromUuid(msg.targetUuid).catch(() => null) : null;
    const actor = doc?.actor ?? (doc?.system ? doc : null);
    const token = doc?.actor ? doc : null;
    if (!actor) return;

    const effScene = _resolveRequestScene(token, requester);
    if (!requester.isGM) {
      let hasParticipant = _hasOwnerPerm(actor, requester);
      if (!hasParticipant) {
        for (const t of (effScene?.tokens ?? [])) {
          if (_hasOwnerPerm(t?.actor, requester)) { hasParticipant = true; break; }
        }
      }
      if (!hasParticipant) {
        for (const c of (globalThis.game?.combat?.combatants ?? [])) {
          if (_hasOwnerPerm(c?.actor, requester)) { hasParticipant = true; break; }
        }
      }
      if (!hasParticipant || (!_hasOwnerPerm(actor, requester) && !_isVisibleOnSceneOrCombat(actor, token, effScene))) {
        console.warn("Warhammer DBC | whWeaponPropEffect отклонён: недостаточно прав или цель скрыта", msg);
        return;
      }
    }

    const patch = _sanitizeConditionPatch(msg.update, actor);
    if (Object.keys(patch).length) await actor.update(patch);
  });
}

if (typeof globalThis.Hooks?.once === "function") {
  globalThis.Hooks.once("ready", () => registerWeaponPropRelay());
}

async function _commitTargetPatch(token, actor, patch) {
  if (!actor || !patch || !Object.keys(patch).length) return false;
  if (actor.isOwner) {
    await actor.update(patch);
    return true;
  }
  if (!game.users?.activeGM) {
    ui.notifications?.warn("Нужен ГМ в игре, чтобы применить эффект к чужому персонажу.");
    return false;
  }
  const targetUuid = token?.document?.uuid || actor.token?.uuid || actor.uuid || "";
  if (!targetUuid) return false;
  return Boolean(await sendGmRequest("whWeaponPropEffect", { targetUuid, update: patch }));
}

/** Таблица интенсивности ЭМИ / Haywire (DoomBC, стр. 167–168). */
export function haywireTableResult(val) {
  const v = Number(val) || 1;
  if (v <= 2) {
    return {
      range: "1–2",
      tier: "Незначительные помехи",
      text: "Заметного эффекта нет (лёгкие помехи в вокс-связи и приборах)."
    };
  }
  if (v <= 4) {
    return {
      range: "3–4",
      tier: "Слабое нарушение",
      text: "Все действия с электроникой, ауспексами, связью и управлением техникой получают штраф −10."
    };
  }
  if (v <= 6) {
    return {
      range: "5–6",
      tier: "Сильное нарушение",
      text: "Все действия с электроникой и техникой получают штраф −20; силовое и шоковое оружие выключается (как Примитивное); силовые щиты снижают рейтинг вдвое (окр.▲)."
    };
  }
  if (v <= 8) {
    return {
      range: "7–8",
      tier: "Мёртвая зона",
      text: "Вся электроника, силовая броня, ауспексы, воксы и энергооружие отключаются; силовые щиты гаснут; техника с электроприводами обездвиживается до спада поля."
    };
  }
  return {
    range: "9–10+",
    tier: "Пробой / Выгорание",
    text: "Как «Мёртвая зона», но электроника и цепи выгорают — приборы и узлы техники выходят из строя (требуется ремонт Tech-Use), кибернетика причиняет 1d5 Усталости."
  };
}

/** Таблица Деформирования (Distortion) для не-техники (Книга Аэльдари #1731, 8 строк). */
export const DISTORTION_TABLE_INFANTRY = Object.freeze([
  {
    min: 1, max: 1, range: "1", title: "Великолепная Удача",
    text: "Цель перемещается в случайную сторону на 2d10 м (1d10: 7–10 вертикально, 1–6 горизонтально). Если оказывается внутри объекта — 1d5 непоглощаемого X урона и выброс в ближайшее свободное пространство (+1d5 непоглощаемого урона за каждые 10 м выброса)."
  },
  {
    min: 2, max: 15, range: "2–15", title: "Перемещенный",
    text: "Цель перемещается в случайную сторону на 3d10 м (1d10: 1–8 горизонтально, 9–10 вертикально). Если внутри объекта — тест T−20 (неважные) / T+10 (важные): провал → выброс и детонация на месте Blast (1d10+2), 1d10 непоглощаемого X урона (нельзя избежать); успех → высвобождается."
  },
  {
    min: 16, max: 30, range: "16–30", title: "Хруст",
    text: "Перемещается и мгновенно возвращается лишь часть тела: существо получает критический I эффект 1d5+2 в место попадания (игнорирует иммунитет к критическим эффектам)."
  },
  {
    min: 31, max: 45, range: "31–45", title: "Толчок",
    text: "На цели центрируется гравитационная аномалия Blast (3d10) (нельзя избежать): тест S−30 против отталкивания или отбрасывание на 5d10+5 м; при приземлении 1 непоглощаемый I(Cr) урон за каждые 5 м, Ничком и тест T−20 или Оглушение на Провалы раундов."
  },
  {
    min: 46, max: 60, range: "46–60", title: "Обжигающий Жар И Хлад",
    text: "Временный варп-разлом (1d10: 1–5 жар, 6–10 холод). Жар: Blast (2d10), 4d10+5 E(Fl), Pen 4, Flame (3d10), Rad (2d10). Холод: Blast (2d10), 1d10 непоглощаемого R урона и снижение AP на 1d5+1."
  },
  {
    min: 61, max: 80, range: "61–80", title: "Выброс Энергии",
    text: "В начале каждого раунда 1d10: на 10 (порог снижается на 1 каждый раунд: 10→9→8…) разлом закрывается с шаблоном Blast (6), 2d10 E, Pen 15, Warp Weapon. Пока открыт — бросок на Феномен +30 (Прорыв +5) и шаблон Haywire (2d10, 5d5)."
  },
  {
    min: 81, max: 99, range: "81–99", title: "Неизбежная Смерть",
    text: "На цели центрируется Blast (9) на 2 раунда: попавшие проходят Athletics(S)−60 или притягиваются к разлому; в начале хода внутри шаблона — 2d10 непоглощаемого X урона и критический X эффект 1d5+2 в случайную часть тела (в голову бонус +2 пропадает); погибшие испаряются."
  },
  {
    min: 100, max: 100, range: "100", title: "Обреченность",
    text: "Существо и все в радиусе 15 м телепортируются в ядро планеты/звезды, пустоту космоса, царство Хаоса, хаотичный регион Паутины, мир-гробницу некрон или иное гибельное место без шансов на спасение (даже вмешательство потусторонних сущностей не спасает)."
  }
]);

/** Таблица Деформирования (Distortion) для техники (Книга Аэльдари #1732, 8 строк). */
export const DISTORTION_TABLE_VEHICLE = Object.freeze([
  {
    min: 1, max: 1, range: "1", title: "Легкая Царапина",
    text: "Техника насильно перемещается на 3d10 м в случайную сторону и снижает AP со стороны попадания на 1d5."
  },
  {
    min: 2, max: 15, range: "2–15", title: "Глубокое Повреждение",
    text: "Несмотря на структуру, техника получает Тяжёлые Повреждения и критический эффект 1d5−1 (мин. 1) в случайную часть техники; AP в месте попадания снижается на 1d5."
  },
  {
    min: 16, max: 30, range: "16–30", title: "Перелом Малых",
    text: "Всё не-основное оружие техники ломается и заклинивает (требуется серьёзный ручной ремонт). Если повреждено энергетическое или огнемётное оружие — в технике начинается Пожар."
  },
  {
    min: 31, max: 45, range: "31–45", title: "Изгиб",
    text: "Основное оружие техники ломается и заклинивает (требуется серьёзный ручной ремонт). Если повреждено энергетическое или огнемётное оружие — в технике начинается Пожар."
  },
  {
    min: 46, max: 60, range: "46–60", title: "Погибельное Пламя",
    text: "Техника получает Пожар: попытки тушения и не загореться получают штраф −30 (для тушения нужно 3 успешных теста, необязательно подряд); гибель члена экипажа даёт ещё −10; гибель всего экипажа детонирует технику изнутри."
  },
  {
    min: 61, max: 80, range: "61–80", title: "Перемещение",
    text: "Техника перемещается на 3d10 м в случайную сторону (1d10: 1–8 горизонтально, 9–10 вертикально). Если внутри объекта — немедленный выброс в свободное пространство и 1d5 непоглощаемого X урона за каждые 3 м."
  },
  {
    min: 81, max: 99, range: "81–99", title: "Взлет",
    text: "Техника подкидывается вверх на 10d1000 м на сверхвысокой скорости (у скиммеров/самолётов временно отключаются управление и двигатели); препятствия пробиваются с получением урона; приземление обычно летально; все тесты экипажа −30 на 1d5 раундов."
  },
  {
    min: 100, max: 100, range: "100", title: "Обреченность",
    text: "Техника и экипаж телепортируются в ядро планеты/звезды, пустоту космоса, царство Хаоса, хаотичный регион Паутины, мир-гробницу некрон или иное гибельное место без шансов на спасение (даже вмешательство потусторонних сущностей не спасает)."
  }
]);

/** Выбрать строку таблицы Деформирования по броску 1d100 (пехота или техника). */
export function distortionTableResult(val, { isVehicle = false } = {}) {
  const v = Math.max(1, Math.min(100, Math.round(Number(val) || 1)));
  const tbl = isVehicle ? DISTORTION_TABLE_VEHICLE : DISTORTION_TABLE_INFANTRY;
  return tbl.find(r => v >= r.min && v <= r.max) || tbl[tbl.length - 1];
}

/** Расчёт попадания Моносети (Monofilament X, Книга Аэльдари #1744): (X×3)+DoF R, Pen = X. */
export function computeMonofilamentHit(rating, dof) {
  const x = Math.max(0, Number(rating) || 0);
  const d = Math.max(0, Number(dof) || 0);
  return {
    damage: x * 3 + d,
    damageType: "rending",
    pen: x,
    cripplingRating: x,
    extremeCritBonus: 2
  };
}

/** Расчёт отброса Вибро (Vibro X, Книга Аэльдари #1752): S−10×X; Ничком ТОЛЬКО при 5+ Провалах. */
export function evaluateVibroKnockback(rating, success, dof) {
  const x = Math.max(0, Number(rating) || 0);
  const d = Math.max(0, Number(dof) || 0);
  if (success) return { knockedBackMeters: 0, prone: false };
  return { knockedBackMeters: x, prone: d >= 5 };
}

/** Расчёт Вибро + Blast по технике (Книга Аэльдари #1752): Operate (Surface) (A) − 10×X, 1 крит/DoF (макс. 6). */
export function evaluateVibroVehicleBlast(rating, success, dof) {
  const x = Math.max(0, Number(rating) || 0);
  const d = Math.max(0, Number(dof) || 0);
  return {
    testMod: -10 * x,
    critCount: success ? 0 : Math.min(6, Math.max(1, d))
  };
}

/** Привязывает обработчик кнопок применения особых свойств оружия. */
export function bindWeaponPropEffectHandlers(html) {
  registerWeaponPropRelay();
  html.querySelectorAll(".wh-wprop-apply-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const msgId = ev.currentTarget.closest?.("[data-message-id]")?.dataset?.messageId
        || html?.dataset?.messageId
        || "";
      await _applyWeaponPropEffect(ev.currentTarget.dataset, { attackMessageId: msgId });
    });
  });
}

// ── Применение эффекта свойства оружия (Оглушающее, Ослепляющее и т.п.) ──────
async function _applyWeaponPropEffect(ds, { attackMessageId = "" } = {}) {
  const targeted = [...(game.user?.targets ?? [])];
  const token = targeted[0] ?? canvas.tokens?.controlled?.[0] ?? null;
  if (!token?.actor) {
    return ui.notifications.warn("⚠️ Отметьте (T) или выберите токен цели на сцене!");
  }
  const actor      = token.actor;
  const propKey    = ds.wpKey      || "";
  const label      = ds.wpLabel    || "Эффект";
  const safeLabel  = esc(label);
  const kind       = ds.wpKind      || "";
  const condition  = ds.wpCondition || "";
  const testChar   = ds.wpTestChar  || "";
  const testMod    = parseInt(ds.wpTestMod || "0");
  const perDoP     = ds.wpLevelPerDop === "1";
  const useRounds  = ds.wpRounds === "1";
  const oddDoP     = ds.wpOddDop === "1";
  const fixedRnd   = parseInt(ds.wpFixedRounds || "0");
  const dmgFormula = ds.wpDamage  || "";
  const isFlame    = propKey === "flame" || (condition === "burning" && /Огонь|Flame/i.test(label));
  const rollMode   = chatMode();

  // ЭМИ / Haywire (DoomBC, стр. 167–168): проверка иммунитета Психокости / haywireImmune
  // у техники от технологических источников, иначе бросок 1d10 (+ рейтинг/мод) по таблице ЭМИ.
  if (kind === "haywire") {
    const isWarpOrPsy = ds.wpSource === "warp" || ds.wpSource === "psy"
      || /варп|пси|warp|psy|деформ|distortion/i.test(label);
    const vehDer = actor.type === "vehicle" ? (actor.system?.derived || {}) : null;
    const isHaywireImmune = Boolean(
      vehDer && (vehDer.haywireImmune || vehDer.wraithbone || vehDer.traitFlags?.haywireImmune || vehDer.traitFlags?.wraithbone)
    );
    if (actor.type === "vehicle" && isHaywireImmune && !isWarpOrPsy) {
      const reason = (vehDer.wraithbone || vehDer.traitFlags?.wraithbone)
        ? "Психокость (Wraithbone)"
        : "Иммунитет к ЭМИ";
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("bolt", "#6fe6ff")}${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">${esc(reason)} — иммунитет к технологическому Haywire!</span></div></div>`
      }, rollMode));
      return;
    }
    const ratingVal = parseInt(ds.wpRating || dmgFormula || "0", 10) || 0;
    const haywireBonus = parseInt(ds.wpHaywireMod || "0", 10) || 0;
    const hRoll = await new Roll("1d10").evaluate();
    const hVal  = hRoll.total + haywireBonus;
    const entry = haywireTableResult(hVal);
    const radiusNote = ratingVal > 0 ? ` · Радиус сферы: <b>${ratingVal} м</b>` : "";
    const warpNote = (actor.type === "vehicle" && isHaywireImmune && isWarpOrPsy)
      ? `<div class="roll-threshold" style="font-size:0.85em;">Психокость не защищает от варп/пси-источника Haywire.</div>`
      : "";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("bolt", "#6fe6ff")}${safeLabel} → ${esc(actor.name)}</div>
        <div class="roll-dice">1d10${haywireBonus ? ` ${haywireBonus > 0 ? "+" : ""}${haywireBonus}` : ""} = <b>${hVal}</b>${radiusNote}</div>
        <div class="roll-outcome"><b>${esc(entry.tier)} (${esc(entry.range)}):</b> ${esc(entry.text)}</div>
        ${warpNote}
        <div class="roll-threshold" style="font-size:0.82em;opacity:.85;">Интенсивность поля снижается на 2 в конце каждого Хода.</div>
      </div>`,
      rolls: [hRoll],
      sound: CONFIG.sounds.dice
    }, rollMode));
    return;
  }

  // Погибель (Bane X, Нургл): техника уже автоматически получает +X непоглощаемого урона
  // в applyDamageToVehicle (vehicle.mjs) — не дублируем урон повторно при клике по кнопке.
  if (kind === "bane" && actor.type === "vehicle") {
    const rating = parseInt(ds.wpRating || dmgFormula || "0") || 0;
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">Погибель (${rating}) по технике уже учитывается автоматически при применении урона атаки (без повторного списания).</span></div></div>`
    }, rollMode));
    return;
  }

  // Грав (стр. 167): Размер 4+ иммунен; тест S − (20×Размер) − (3×AP торса).
  if (kind === "grav" && (Number(actor.system.sizeTotal ?? actor.system.size) || 0) >= 4) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">Размер 4+ — иммунитет к Грав-эффекту.</span></div></div>`
    }, rollMode));
    return;
  }

  const allRolls = [];
  const ratingVal = parseInt(ds.wpRating || dmgFormula || "0") || 0;

  // Тест сопротивления цели (если задана характеристика)
  let resisted = false, rollHtml = "", deg = 1;
  // Моносеть (Monofilament X): цель выбирает лучшую из A или S.
  let effChar = testChar;
  if (kind === "monofilament") {
    const agV = actor.system.characteristics?.ag?.total ?? 0;
    const sV  = actor.system.characteristics?.s?.total ?? 0;
    effChar = agV >= sV ? "ag" : "s";
  }
  // Техника: Distortion просто наносит X непоглощаемого урона без теста T (Книга Аэльдари #1729);
  // Vibro по технике в Blast — тест Operate (Surface) (A) − 10×X (1 крит за Провал, макс. 6; #1752).
  if ((kind === "distortion" || kind === "vibro") && actor.type === "vehicle") {
    effChar = "";
  }
  if (effChar) {
    const charTotal = actor.system.characteristics?.[effChar]?.total ?? 0;
    let effMod = testMod;
    if (kind === "distortion" && ratingVal > 0) {
      // Канон (Книга Аэльдари #1729): всегда T − 10×X (защита от устаревших кнопок чата с −15×X).
      effMod = -(ratingVal * 10);
    } else if (kind === "grav") {
      const sz = Number(actor.system.sizeTotal ?? actor.system.size) || 0;
      const bodyAP = Number(actor.system.absorption?.armorOnly?.body) || 0;
      effMod += -(20 * sz) - (3 * bodyAP);
    }
    const fatPen = actor.type === "vehicle" ? 0 : evaluateFatiguePenalty(actor, effChar).penalty;
    const haemPen = (effChar === "t" && actor.system.conditions?.haemorrhaging) ? -5 * (Number(actor.system.conditions.haemorrhagingLevel) || 0) : 0;
    const threshold = charTotal + effMod + fatPen + haemPen;
    const roll      = await new Roll("1d100").evaluate();
    allRolls.push(roll);
    const rv        = roll.total;
    // Общий тест (стр. 25) с Unnatural характеристики сопротивления.
    const _t        = evalTest(rv, threshold, testOpts(actor, effChar));
    resisted        = _t.success;
    deg             = _t.deg;
    rollHtml = `
      <div class="roll-threshold">${esc(effChar.toUpperCase())}: <b>${charTotal}</b>${effMod !== 0 ? ` ${effMod >= 0 ? "+" : ""}${effMod}` : ""}${fatPen ? ` ${fatPen >= 0 ? "+" : "−"}${Math.abs(fatPen)} (Уст.)` : ""}${haemPen ? ` ${haemPen} (Обескр.)` : ""} → Порог: <b>${threshold}</b></div>
      <div class="roll-dice">Бросок: <b>${rv}</b></div>
      <div class="roll-outcome">${resisted
        ? `<span class="roll-success">Цель сопротивилась — эффект не наложен</span>`
        : `<span class="roll-failure">Провал (${deg} ст.) — эффект наложен</span>`}</div>`;
  }

  // Состояния, которые накладываем при провале
  const conditionsToApply = [];
  if (kind === "grav") conditionsToApply.push(["prone", false], ["helpless", false]);
  else if (kind === "monofilament") conditionsToApply.push(["pinned", false], ["helpless", false]);
  else if (condition)  conditionsToApply.push([condition, true]);

  let appliedNote = "";
  if (!resisted && conditionsToApply.length) {
    const update = {};
    const applied = [];
    for (const [cond, hasLevel] of conditionsToApply) {
      if (cond === "fatigued") {
        // Источник истины для усталости — system.fatigue.value (statuses.mjs сбрасывает conditions.fatigued при value === 0).
        const fatAdd = hasLevel
          ? (perDoP ? (oddDoP ? Math.ceil(deg / 2) : deg) : (fixedRnd || 1))
          : 1;
        const curFat = Number(actor.system?.fatigue?.value) || 0;
        const nextFat = curFat + Math.max(1, fatAdd);
        update["system.fatigue.value"] = nextFat;
        update["system.conditions.fatigued"] = true;
        const fatThr = Number(actor.system?.fatigue?.max)
          || ((actor.system?.characteristics?.t?.bonus ?? 0) + (actor.system?.characteristics?.wp?.bonus ?? 0));
        const ko = fatThr > 0 && nextFat >= fatThr;
        if (ko) update["system.conditions.unconscious"] = true;
        applied.push(`${safeLabel} (+${Math.max(1, fatAdd)} Усталости → ${nextFat}${ko ? ", без сознания!" : ""})`);
        continue;
      }
      update[`system.conditions.${cond}`] = true;
      const levelField = CONDITION_LEVEL_FIELD[cond];
      if (hasLevel && levelField) {
        let lvl = perDoP ? (oddDoP ? Math.ceil(deg / 2) : deg) : (fixedRnd || 1);
        // Оккулоб (стр. 486): Blinding ослепляет не дольше 1 Раунда (кроме VIII/XVIII).
        if (cond === "blinded" && physiology(actor).blindCap) lvl = Math.min(lvl, 1);
        const cur = actor.system.conditions?.[levelField] ?? 0;
        update[`system.conditions.${levelField}`] = Math.max(cur, lvl);
        applied.push(`${safeLabel} (${useRounds ? "раундов" : "ур."}: ${lvl})`);
      } else {
        applied.push(
          cond === "prone" ? "Сбита с ног"
            : cond === "helpless" ? "Беспомощна"
              : cond === "pinned" ? (kind === "monofilament" ? "Связана (Моносеть)" : "Прижата")
                : cond === "stupor" ? "Ступор (Сновидение)"
                  : safeLabel
        );
      }
    }
    // Flame (напр. 2d10): рейтинг задаёт формулу урона Горения в конце хода (поглощается T.b), а не мгновенный непоглощаемый урон!
    const burnFormula = isFlame && SAFE_BURN_FORMULA_RE.test(String(dmgFormula || "").trim())
      ? String(dmgFormula).trim()
      : "";
    if (burnFormula) {
      update["flags.warhammer-dbc.burningFormula"] = burnFormula;
    }
    const okPatch = await _commitTargetPatch(token, actor, update);
    const burnNote = burnFormula ? ` (горение в конце хода: ${esc(burnFormula)} E(Fl) без брони)` : "";
    appliedNote = `<div class="roll-threshold">Состояние: <b>${applied.join(", ")}</b>${burnNote}${!actor.isOwner && okPatch ? " (отправлено ГМу)" : ""}</div>`;
  }
  if (!resisted && kind === "challenge") {
    appliedNote += `<div class="roll-threshold">⚔️ <b>Вызов (Кхорн):</b> до конца следующего Хода цель не может добровольно выходить из рукопашной (кроме уклонения от атаки по площади).</div>`;
  }

  // Особые интерактивные эффекты (Моносеть, Вибро, Деформирование)
  let extraNote = "";
  if (!resisted && kind === "monofilament") {
    const jRoll = await new Roll("1d5").evaluate();
    allRolls.push(jRoll);
    const mono = computeMonofilamentHit(ratingVal, deg);
    extraNote += `<div class="roll-threshold">🕸️ <b>Моносеть (${ratingVal}):</b> 1d5 = <b>${jRoll.total}</b>${jRoll.total <= ratingVal ? " → <b>ПОПАДАНИЕ В СОЧЛЕНЕНИЕ!</b>" : ""} · Урон <b>${mono.damage} R</b>, Pen <b>${mono.pen}</b>, −1 AP во всех частях (против Monofilament). Экстремальный урон / Крит. эффект <b>+${mono.extremeCritBonus}</b>. Освободившаяся цель (получившая урон) получает <b>Crippling (${mono.cripplingRating})</b>. Режется клинком Pen 4+ или Power Field.</div>`;
  }
  if (kind === "vibro") {
    if (actor.type === "vehicle") {
      // Книга Аэльдари #1752: если оружие с Blast и техника полностью в шаблоне — Operate (Surface) (A) − 10×X, 1 крит за Провал (макс. 6).
      const opBase = Number(actor.system?.derived?.effectiveOperate ?? actor.system?.operate) || 0;
      const opMod = -(ratingVal * 10);
      const opThr = opBase + opMod;
      const opRoll = await new Roll("1d100").evaluate();
      allRolls.push(opRoll);
      const opRes = evalTest(opRoll.total, opThr);
      const vb = evaluateVibroVehicleBlast(ratingVal, opRes.success, opRes.deg);
      extraNote += `<div class="roll-threshold">〰️ <b>Вибро + Blast по технике — Operate (Surface) (A) ${opMod}:</b> база <b>${opBase}</b> → порог <b>${opThr}</b>, 1d100 = <b>${opRoll.total}</b> → ${opRes.success
        ? `<span class="roll-success">пилот удержал машину (без критов)</span>`
        : `<span class="roll-failure">провал (${opRes.deg} ст.) → <b>${vb.critCount}</b> Крит. Поврежд. (1 за Провал, макс. 6; если техника полностью в шаблоне Blast)</span>`}</div>`;
    } else {
      const sTot = actor.system.characteristics?.s?.total ?? 0;
      const sFatPen = evaluateFatiguePenalty(actor, "s").penalty;
      const sMod = ratingVal > 0 ? -(ratingVal * 10) : testMod;
      const sThr = sTot + sMod + sFatPen;
      const sRoll = await new Roll("1d100").evaluate();
      allRolls.push(sRoll);
      const sRes = evalTest(sRoll.total, sThr, testOpts(actor, "s"));
      const kb = evaluateVibroKnockback(ratingVal, sRes.success, sRes.deg);
      if (kb.prone) {
        await _commitTargetPatch(token, actor, { "system.conditions.prone": true });
      }
      extraNote += `<div class="roll-threshold">〰️ <b>Вибро — отброс (S${sMod}${sFatPen ? ` ${sFatPen >= 0 ? "+" : "−"}${Math.abs(sFatPen)} уст.` : ""}):</b> порог <b>${sThr}</b>, 1d100 = <b>${sRoll.total}</b> → ${sRes.success
        ? `<span class="roll-success">устоял</span>`
        : `<span class="roll-failure">отброшен на ${kb.knockedBackMeters} м${kb.prone ? ` и сбит с ног (Ничком, ${sRes.deg} Провалов ≥ 5)!` : ` (${sRes.deg} Провалов; Ничком только при 5+)`}</span>`}</div>`;
    }
  }
  if (kind === "distortion") {
    const isVeh = actor.type === "vehicle";
    const dRoll = await new Roll("1d100").evaluate();
    allRolls.push(dRoll);
    const dv = dRoll.total;
    const entry = distortionTableResult(dv, { isVehicle: isVeh });
    extraNote += `<div class="roll-threshold">🕳️ <b>Таблица Деформирования (${isVeh ? "техника" : "не-техника"}, 1d100 = ${dv} · ${esc(entry.range)}):</b> <b>${esc(entry.title)}:</b> ${esc(entry.text)}</div>`;
  }

  // Доп. урон (Токсичное, Грав, Погибель, Вибро, Деформирование) — через applyDamageToToken
  // (сохраняет крит-таблицы, откат урона, корректную обработку Орд/техники и GM-релей).
  // Flame НЕ наносит мгновенного непоглощаемого урона — его рейтинг уходит в Горение!
  let dmgNote = "";
  const effDmgFormula = isFlame ? ""
    : (kind === "vibro" && actor.type === "vehicle") ? ""
    : (kind === "distortion" && actor.type === "vehicle") ? String(ratingVal)
    : (!resisted && kind === "grav") ? `1d10 + ${deg}`
    : (!resisted && kind === "bane") ? String(deg)
    : (!resisted && (kind === "vibro" || kind === "distortion")) ? String(ratingVal + deg)
    : (kind === "monofilament" || kind === "challenge") ? ""
    : dmgFormula;
  if (!resisted && effDmgFormula) {
    const dmgRoll = await new Roll(effDmgFormula).evaluate();
    allRolls.push(dmgRoll);
    const dmg = Math.max(0, Number(dmgRoll.total) || 0);
    if (dmg > 0) {
      const extraDmgType = kind === "grav" ? "impact"
        : kind === "bane" ? "chemical"
        : (kind === "distortion" || kind === "vibro") ? "blast"
        : "energy";
      const extraSubtype = kind === "grav" ? "Cr" : "";
      const applied = await applyDamageToToken(token, {
        rawDamage: dmg,
        penetration: 0,
        damageType: extraDmgType,
        subtype: extraSubtype,
        hitLocation: "Торс",
        attackerName: label,
        weaponName: label,
        unsoakable: true,
        ignoreShield: true,
        ignoreArmor: true
      }, { attackMessageId });
      dmgNote = `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Доп. непоглощаемый урон${kind === "grav" ? " (I(Cr) в ногу/торс)" : kind === "bane" ? " (C, Погибель — минуя иммунитет к ядам)" : (kind === "vibro" || kind === "distortion") ? " (X, взрывной)" : ""}: <b>${dmg}</b>${!actor.isOwner && applied ? " (отправлено ГМу)" : ""}</div>`;
    }
  }

  const messageData = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${safeLabel} → ${esc(actor.name)}</div>
        ${rollHtml}
        ${appliedNote}
        ${extraNote}
        ${dmgNote}
      </div>`,
    rolls: allRolls,
    sound: allRolls.length ? CONFIG.sounds.dice : null
  }, rollMode);
  await ChatMessage.create(messageData);
}
