/**
 * Механика Силовых щитов Warhammer FFG.
 *
 * При получении попадания персонаж бросает d100:
 *   rv ≤ rating              → щит поглощает удар (попадание аннулировано)
 *   rating < rv ≤ rating+threshold → перегрузка (щит отключается, нужен ремонт)
 *   rv > rating + threshold  → щит не сработал
 */

import { SHIELD_STATUS } from "../constants/shield-enums.mjs";
import { applyShieldOverloadQuality, applyShieldRatingQuality } from "../constants/quality.mjs";
import { resolveImplantShieldStats } from "../constants/implant-mechanics.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { builtInArmorShieldFor, fieldModeEffects } from "../constants/drukhari-armor-fields.mjs";
import { esc } from "../helpers/html.mjs";

// Источник состояния щита: у forcefield — прямо в system; у импланта (Боевые Латы
// Скитарии и т.п. со встроенным дефлектором) — в system.shield. Возвращаем сам
// под-объект и префикс пути для item.update().
function _sstate(item) {
  return (item.type === "implant" || item.type === "cybernetic")
    ? { sys: item.system.shield || {}, p: "system.shield." }
    : { sys: item.system,             p: "system." };
}

/** Патч выключения/перегрузки: для щитов с особым рейтингом (isSpecialRating) не затираем currentRating в 0. */
function _deactivatePatch(p, sys, status = "inactive") {
  const patch = {
    [p + "status"]: status
  };
  if (p === "system.") patch["system.equipped"] = false;
  if (!sys?.isSpecialRating) patch[p + "currentRating"] = 0;
  return patch;
}

// ── Вкл/выкл щит ─────────────────────────────────────────────────────────────

export async function _toggleShield(actor, item) {
  if ((item.type === "implant" || item.type === "cybernetic") && !item.getFlag?.("warhammer-dbc", "installed")) {
    ui.notifications?.warn("Имплант не установлен — сначала установите его в Хирургеоне.");
    return;
  }
  const isImp = item.type === "implant" || item.type === "cybernetic";
  const qBoost = Number(actor?.system?.frameState?.qualityBoost) || 0;
  const impShStats = isImp ? resolveImplantShieldStats(item, qBoost) : null;
  const { sys: rawSys, p } = _sstate(item);
  const sys = impShStats ? { ...rawSys, ...impShStats } : rawSys;
  const status = rawSys.status || "inactive";

  // Перегружен/повреждён — только выключить
  if (status === "overloaded" || status === "damaged") {
    await item.update(_deactivatePatch(p, sys, "inactive"));
    await _shieldChatMsg(actor, item,
      `${rollIcon("shield","#ff6b6b")}Щит деактивирован`,
      `${esc(item.name)} выключен вручную.`,
      "shield-msg-off"
    );
    return;
  }

  if (status === "active") {
    // Выключить
    await item.update(_deactivatePatch(p, sys, "inactive"));
    if ((actor?.type === "daemon" || actor?.type === "demonPrince") && /Sorcerous Barrier|Чародейский Барьер/i.test(item.name || "")) {
      await actor.setFlag?.("warhammer-dbc", "sorcerousBarrierOff", true);
    }
    await _shieldChatMsg(actor, item,
      `${rollIcon("shield","#ff6b6b")}Щит деактивирован`,
      `${esc(item.name)} выключен.`,
      "shield-msg-off"
    );
  } else {
    // Включить. Рейтинг щита ФИКСИРОВАН (это верхняя граница диапазона «1–X»,
    // а не результат броска) — стр. 240. Бросок d100 делается только при
    // получении попадания (_rollShieldActivation), а не при активации.
    let rating = Number(sys.currentRating) || 0;

    if (!sys.isSpecialRating) {
      const max = sys.ratingMax || 35;
      // Рейтинг не может быть > 99 (с перегрузкой или Arts.Q) или > 90 (без);
      // у forcefield Ремесленного качества (Arts.Q) дополнительно +5 к рейтингу (до 99).
      rating = item.type === "forcefield"
        ? applyShieldRatingQuality(max, sys.overloadThreshold || 0, item.system.quality || "common", item)
        : Math.min(max, (sys.overloadThreshold > 0) ? 99 : 90);
    } else if (rating <= 0 && (Number(sys.ratingMax) || 0) > 0) {
      // Фолбэк для старых предметов, у которых особый рейтинг ранее обнулился
      rating = Number(sys.ratingMax);
    }
    // Особый рейтинг (Мерцающие Робы 1–PR×9 и т.п.) — сохраняется между включениями.

    // Правило одной природы: одновременно активен только один щит каждой
    // природы. Включение второго перегружаемого не-дефлекторного щита той же
    // природы перегружает оба (стр. 240) — тогда новый щит не активируется, а
    // сам уходит в перегрузку. Дефлекторы и неперегружаемые щиты взаимную
    // перегрузку не вызывают: прежний просто выключается.
    const conflict = await _enforceSingleShieldPerNature(actor, item, sys);
    if (conflict.selfOverload) {
      await item.update(_deactivatePatch(p, sys, "overloaded"));
      await _shieldChatMsg(actor, item,
        `${rollIcon("warn","#ffb84d")}Взаимная перегрузка`,
        `${esc(item.name)} перегрузился при попытке активировать второй ${_shieldNatureLabel(sys.shieldNature).toLowerCase()} щит той же природы — оба требуют обслуживания.`,
        "shield-msg-overload"
      );
      return;
    }

    if (sys.isSpecialRating) {
      await _shieldChatMsg(actor, item,
        `${rollIcon("shield","#4dffa6")}Щит активирован`,
        `${esc(item.name)} активирован (особый рейтинг: ${rating}).`,
        "shield-msg-active"
      );
    } else {
      const effOv = item.type === "forcefield"
        ? applyShieldOverloadQuality(sys.overloadThreshold || 0, item.system.quality || "common", item)
        : (Number(sys.overloadThreshold) || 0);
      await _shieldChatMsg(actor, item,
        `${rollIcon("shield","#4dffa6")}Щит активирован`,
        `${esc(item.name)} — рейтинг <b>1–${rating}</b>${effOv > 0
          ? `, перегрузка 1–${effOv}` : ", без перегрузки"}. ` +
        `Тип: ${_shieldTypeLabel(sys.shieldType)}, природа: ${_shieldNatureLabel(sys.shieldNature)}.`,
        "shield-msg-active"
      );
    }

    const actPatch = {
      [p + "status"]:        "active",
      [p + "currentRating"]: rating
    };
    if (impShStats) {
      actPatch[p + "enabled"]           = true;
      actPatch[p + "shieldNature"]      = impShStats.shieldNature;
      actPatch[p + "shieldType"]        = impShStats.shieldType;
      actPatch[p + "ratingMin"]         = impShStats.ratingMin;
      actPatch[p + "ratingMax"]         = impShStats.ratingMax;
      actPatch[p + "overloadThreshold"] = impShStats.overloadThreshold;
    }
    if (p === "system.") actPatch["system.equipped"] = true;
    await item.update(actPatch);
    if ((actor?.type === "daemon" || actor?.type === "demonPrince") && /Sorcerous Barrier|Чародейский Барьер/i.test(item.name || "")) {
      await actor.setFlag?.("warhammer-dbc", "sorcerousBarrierOff", false);
    }
  }
}

// Разруливает уже активные щиты той же природы при включении нового (стр. 240),
// включая установленные импланты со встроенным щитом.
// Дефлектор с любой из сторон конфликта сосуществует без перегрузки (прежний
// просто выключается). Между двумя перегружаемыми не-дефлекторными щитами
// одной природы — взаимная перегрузка (оба выбывают, включая новый → selfOverload).
async function _enforceSingleShieldPerNature(actor, newItem, newSys) {
  const nature = newSys.shieldNature || "technological";
  const others = (actor.items?.contents ?? []).filter(i => {
    if (i.id === newItem.id) return false;
    if (i.type === "forcefield") {
      return i.system?.status === "active" && (i.system.shieldNature || "technological") === nature;
    }
    if ((i.type === "implant" || i.type === "cybernetic") && i.getFlag?.("warhammer-dbc", "installed")) {
      const sh = i.system?.shield;
      return sh?.status === "active" && (sh.shieldNature || "technological") === nature;
    }
    return false;
  });
  if (!others.length) return { selfOverload: false };

  const newDeflector = newSys.shieldType === "deflector";
  const newOverloads = (newSys.overloadThreshold || 0) > 0;
  const newAllowTechCoexist = Boolean(newSys.allowTechCoexist && nature === "technological");
  const qBoost = Number(actor?.system?.frameState?.qualityBoost) || 0;
  let selfOverload = false;

  const itemUpdates = [];
  const chatEvents = [];

  for (const other of others) {
    const { sys: os, p: op } = _sstate(other);
    const otherStats = (other.type === "implant" || other.type === "cybernetic")
      ? resolveImplantShieldStats(other, qBoost)
      : null;
    // Встроенный Рефрактор может быть активен одновременно с другим технологическим щитом без взаимной перегрузки.
    if (nature === "technological" && (newAllowTechCoexist || otherStats?.allowTechCoexist)) {
      continue;
    }
    const otherDeflector = os.shieldType === "deflector";
    const otherOverloads = (otherStats ? otherStats.overloadThreshold : (os.overloadThreshold || 0)) > 0;
    // Дефлектор с любой стороны: не вызывает перегрузки, но по стр. 240 активным
    // остаётся только один щит каждой природы — прежний просто выключается.
    if (newDeflector || otherDeflector) {
      itemUpdates.push({ other, patch: _deactivatePatch(op, os, "inactive") });
      chatEvents.push([
        other,
        `${rollIcon("shield","#ff6b6b")}Щит выключен`,
        `${esc(other.name)} выключен без перегрузки (Дефлектор): активен только один ${_shieldNatureLabel(nature).toLowerCase()} щит.`,
        "shield-msg-off"
      ]);
      continue;
    }

    if (newOverloads && otherOverloads) {
      // Взаимная перегрузка: гаснут оба.
      selfOverload = true;
      itemUpdates.push({ other, patch: _deactivatePatch(op, os, "overloaded") });
      chatEvents.push([
        other,
        `${rollIcon("warn","#ffb84d")}Взаимная перегрузка`,
        `${esc(other.name)} перегружен: активирован второй ${_shieldNatureLabel(nature).toLowerCase()} щит той же природы.`,
        "shield-msg-overload"
      ]);
    } else {
      // Хотя бы один неперегружаемый — прежний просто выключается.
      itemUpdates.push({ other, patch: _deactivatePatch(op, os, "inactive") });
      chatEvents.push([
        other,
        `${rollIcon("shield","#ff6b6b")}Щит выключен`,
        `${esc(other.name)} выключен: одновременно активен только один ${_shieldNatureLabel(nature).toLowerCase()} щит.`,
        "shield-msg-off"
      ]);
    }
  }

  if (itemUpdates.length) {
    if (typeof actor.updateEmbeddedDocuments === "function") {
      await actor.updateEmbeddedDocuments("Item", itemUpdates.map(({ other, patch }) => ({ _id: other.id, ...patch })));
    } else {
      for (const { other, patch } of itemUpdates) await other.update(patch);
    }
  }
  for (const [other, title, body, cls] of chatEvents) {
    await _shieldChatMsg(actor, other, title, body, cls);
  }
  return { selfOverload };
}

// ── Бросок щита при попадании ─────────────────────────────────────────────────

export async function _rollShieldActivation(actor, item) {
  const { sys, p } = _sstate(item);

  if (sys.status !== "active") {
    ui.notifications.warn(`${item.name}: щит не активен. Сначала включите щит.`);
    return null;
  }

  const rawRating = sys.currentRating || 0;
  const rating = (item.type === "forcefield" && !sys.isSpecialRating && (Number(sys.ratingMax) || 0) > 0 && rawRating === Number(sys.ratingMax))
    ? applyShieldRatingQuality(sys.ratingMax, sys.overloadThreshold || 0, item.system.quality || "common", item)
    : rawRating;
  // Качество влияет на рейтинг Перегрузки только у силовых полей (forcefield);
  // у имплантов со встроенным дефлектором качество к перегрузке не применяется.
  const threshold = applyShieldOverloadQuality(
    sys.overloadThreshold || 0,
    item.type === "forcefield" ? item.system.quality : "common",
    item
  );

  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;

  // Стр. 240: бросок в пределах рейтинга → удар нивелирован. Бросок в пределах
  // рейтинга перегрузки (после «/») — это ПОДМНОЖЕСТВО успеха (низкий бросок):
  // щит СРАБАТЫВАЕТ (удар поглощён), но перегружается и выключается.
  const absorbed   = rv <= rating;
  const overloaded = absorbed && threshold > 0 && rv <= threshold;

  let msgTitle = "";
  let msgBody  = "";
  let msgCss   = "";

  if (overloaded) {
    msgTitle = `${rollIcon("shield","#ffb84d")}Щит поглотил удар и перегрузился!`;
    msgBody  = `Бросок <b>${rv}</b> ≤ Рейтинг <b>${rating}</b> — попадание аннулировано,
                но результат попал в рейтинг перегрузки (≤ ${threshold}).
                Щит отключён, требует обслуживания перед повторной активацией.`;
    msgCss   = "shield-msg-overload";
    await item.update(_deactivatePatch(p, sys, "overloaded"));

  } else if (absorbed) {
    msgTitle = `${rollIcon("shield","#4dffa6")}Щит поглотил удар!`;
    msgBody  = `Бросок <b>${rv}</b> ≤ Рейтинг <b>${rating}</b> — попадание аннулировано.`;
    msgCss   = "shield-msg-absorbed";

  } else {
    msgTitle = "Щит не сработал";
    msgBody  = `Бросок <b>${rv}</b> &gt; Рейтинг <b>${rating}</b> — щит не активировался, урон проходит.`;
    msgCss   = "shield-msg-fail";
  }

  const rollMode = chatMode();
  const msgData  = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-shield-msg ${msgCss}">
        <div class="shield-msg-header">${msgTitle}</div>
        <div class="shield-msg-shield-name">
          ${_shieldNatureIcon(sys.shieldNature)} ${esc(item.name)}
        </div>
        <div class="shield-msg-body">${msgBody}</div>
        <div class="shield-msg-stats">
          Рейтинг: <b>${rating}</b> |
          Порог перегрузки: <b>${threshold > 0 ? threshold : "−"}</b> |
          Тип: ${_shieldTypeLabel(sys.shieldType)} |
          Природа: ${_shieldNatureLabel(sys.shieldNature)}
        </div>
      </div>`,
    rolls: [roll],
    sound: CONFIG.sounds.dice
  }, rollMode);
  await ChatMessage.create(msgData);

  return { absorbed, overloaded, roll: rv };
}

// ── Ремонт щита ───────────────────────────────────────────────────────────────

export async function _repairShield(actor, item) {
  const { sys, p } = _sstate(item);
  await item.update(_deactivatePatch(p, sys, "inactive"));
  await _shieldChatMsg(actor, item,
    `${rollIcon("wrench","#6fe6ff")}Щит отремонтирован`,
    `${esc(item.name)} восстановлен и готов к активации.`,
    "shield-msg-repair"
  );
}

// ── Врождённые щиты Демонов (Чародейский Барьер Тзинча 1–35, Истинная Форма 1–10) ──

const INNATE_DAEMON_SHIELDS = {
  sorcerousBarrier: { name: "Чародейский Барьер (Тзинч)", rating: 35, shieldType: "dome", shieldNature: "warp", overload: 0 },
  trueForm:         { name: "Истинная Форма (Сквозной щит)", rating: 10, shieldType: "penetrating", shieldNature: "warp", overload: 0 },
  incubusDeflector: { name: "Щит-Дефлектор (Латы Инкуба)", rating: 20, shieldType: "deflector", shieldNature: "technological", overload: 0 }
};

/** Переключить Чародейский Барьер Тзинча с синхронизацией одноимённого предмета forcefield (если есть). */
export async function _toggleDaemonSorcerousBarrier(actor) {
  const curOff = Boolean(
    typeof actor.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "sorcerousBarrierOff")
      : actor.flags?.["warhammer-dbc"]?.sorcerousBarrierOff
  );
  const nextOff = !curOff;
  if (typeof actor.setFlag === "function") {
    await actor.setFlag("warhammer-dbc", "sorcerousBarrierOff", nextOff);
  }
  const items = actor.items?.contents ?? (Array.isArray(actor.items) ? actor.items : []);
  const barrierItems = items.filter(i => i.type === "forcefield" && /Sorcerous Barrier|Чародейский Барьер/i.test(i.name || ""));
  for (const bi of barrierItems) {
    if (typeof bi.update !== "function") continue;
    const rMax = Number(bi.system?.ratingMax) || 35;
    await bi.update({
      "system.status": nextOff ? "inactive" : "active",
      "system.equipped": !nextOff,
      "system.currentRating": nextOff ? 0 : rMax
    });
  }
  return { off: nextOff };
}

/** Ручной бросок врождённого или встроенного в броню щита (1d100 ≤ рейтинг). */
export async function _rollInnateShield(actor, kind = "trueForm", itemId = "") {
  let def = INNATE_DAEMON_SHIELDS[kind] || INNATE_DAEMON_SHIELDS.trueForm;
  const armorItem = itemId
    ? actor?.items?.get?.(itemId)
    : (actor?.items || []).find?.(i => i?.type === "armor" && i.system?.equipped && builtInArmorShieldFor(i, actor)?.key === kind) || null;
  if (kind === "armorField" && armorItem) {
    const fsh = fieldModeEffects(armorItem).shield;
    if (fsh) {
      def = { name: `${armorItem.name} — Защитное поле`, rating: Number(fsh.ratingMax) || 25, shieldType: "dome", shieldNature: "technological", overload: Number(fsh.overload) || 0 };
    }
  } else if (armorItem && kind !== "sorcerousBarrier" && kind !== "trueForm") {
    const bsh = builtInArmorShieldFor(armorItem, actor);
    if (bsh) {
      def = { name: bsh.name, rating: bsh.ratingMax, shieldType: bsh.shieldType, shieldNature: bsh.shieldNature, overload: bsh.overloadThreshold || 0 };
    }
  }
  if (kind === "armorField" && !(armorItem && fieldModeEffects(armorItem).shield)) {
    globalThis.ui?.notifications?.warn("Режим «Защитное поле» брони не активен.");
    return null;
  }
  const ov = Math.max(0, Number(def.overload) || 0);
  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;
  const absorbed = rv <= def.rating;
  const overloaded = absorbed && ov > 0 && rv <= ov;
  if (overloaded && kind === "armorField" && armorItem && typeof armorItem.update === "function") {
    await armorItem.update({
      "system.fieldMode": "",
      "flags.warhammer-dbc.shieldOverloaded": true,
      "flags.warhammer-dbc.fieldShieldOverloadedAt": Date.now()
    });
  }
  const msgTitle = overloaded
    ? `${rollIcon("warn", "#ffb84d")}Щит поглотил удар и перегрузился!`
    : absorbed
      ? `${rollIcon("shield", "#4dffa6")}Щит поглотил удар!`
      : "Щит не сработал";
  const msgBody = overloaded
    ? `Бросок <b>${rv}</b> ≤ Рейтинг <b>${def.rating}</b> (перегрузка ≤ <b>${ov}</b>) — попадание аннулировано, поле отключено на минуту.`
    : absorbed
      ? `Бросок <b>${rv}</b> ≤ Рейтинг <b>${def.rating}</b> — попадание аннулировано.`
      : `Бросок <b>${rv}</b> &gt; Рейтинг <b>${def.rating}</b> — щит не сработал, урон проходит.`;
  const msgCss = overloaded ? "shield-msg-overloaded" : (absorbed ? "shield-msg-absorbed" : "shield-msg-fail");
  const rollMode = chatMode();
  const msgData = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-shield-msg ${msgCss}">
        <div class="shield-msg-header">${msgTitle}</div>
        <div class="shield-msg-shield-name">
          ${_shieldNatureIcon(def.shieldNature)} ${esc(def.name)}
        </div>
        <div class="shield-msg-body">${msgBody}</div>
        <div class="shield-msg-stats">
          Рейтинг: <b>1–${def.rating}</b> |
          Перегрузка: <b>${ov > 0 ? `≤ ${ov}` : "−"}</b> |
          Тип: ${_shieldTypeLabel(def.shieldType)} |
          Природа: ${_shieldNatureLabel(def.shieldNature)}
        </div>
      </div>`,
    rolls: [roll],
    sound: CONFIG.sounds.dice
  }, rollMode);
  await ChatMessage.create(msgData);
  return { absorbed, overloaded, roll: rv, rating: def.rating, kind };
}

// ── Вспомогательные ───────────────────────────────────────────────────────────

function _shieldTypeLabel(type) {
  const map = { dome: "Купол", deflector: "Дефлектор", penetrating: "Сквозной" };
  return map[type] || type;
}

function _shieldNatureLabel(nature) {
  return nature === "warp" ? "Чародейский" : "Технологический";
}

function _shieldNatureIcon(nature) {
  return nature === "warp" ? rollIcon("spark","#c98bff") : rollIcon("gear","#8fd0ff");
}

async function _shieldChatMsg(actor, item, title, body, css) {
  const rollMode = chatMode();
  const msgData  = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-shield-msg ${css}">
        <div class="shield-msg-header">${title}</div>
        <div class="shield-msg-shield-name">
          ${_shieldNatureIcon(_sstate(item).sys.shieldNature)} ${esc(item.name)}
        </div>
        <div class="shield-msg-body">${body}</div>
      </div>`
  }, rollMode);
  await ChatMessage.create(msgData);
}