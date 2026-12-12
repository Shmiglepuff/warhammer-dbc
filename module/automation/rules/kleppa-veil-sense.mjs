// module/automation/rules/kleppa-veil-sense.mjs
// Живой детектор колебаний Завесы и Варп-Прорывов для Вислоухой Клёппы (Foundry VTT v13–v14).
// Реагирует на сдвиги Истончения Завесы (сцена / Нексус Сцен) и на псайкерские Психические Феномены
// и Варп-Прорывы в чате, если Клёппа присутствует на сцене (токен, миньон Свиты или предмет в инвентаре).

import { veilTotal, veilLevelInfo, warpGod } from "../../constants/veil.mjs";
import { readVeilForScene } from "../../constants/scene-nexus.mjs";
import { NS, esc, isActiveGM, formatSigned } from "../core/utils.mjs";
import { getLinkedMinions } from "../apps/minions/links.mjs";

const KLEPPA_RE = /клёпп|клепп|kleppa/i;
const KLEPPA_ABILITY_RE = /Камертон Завесы/i;
const BREACH_NOTE_RE = /прорыв|разрыв|пришеств|бреш|варп-шторм|breach|tear|peril/i;
const PHEN_NOTE_RE = /феномен|ритуал|аномал|оскверн|phenomen|ritual|warp/i;
const KLEPPA_IMG = "systems/warhammer-dbc/assets/bestiary/portraits/beast_kleppa.webp";

const _lastSceneState = new Map();
let _hooksRegistered = false;

function _iterCollection(col) {
  if (!col) return [];
  if (Array.isArray(col)) return col;
  if (typeof col.values === "function") return Array.from(col.values());
  if (Array.isArray(col.contents)) return col.contents;
  return [];
}

function _resolveActorByUuid(uuid) {
  if (!uuid) return null;
  if (typeof globalThis.fromUuidSync === "function") {
    try { return globalThis.fromUuidSync(uuid); } catch { /* ignore */ }
  }
  const m = String(uuid).match(/^Actor\.(.+)$/);
  if (m && globalThis.game?.actors?.get) return globalThis.game.actors.get(m[1]) || null;
  return null;
}

/** Является ли актор Вислоухой Клёппой (по имени, заметкам или способности «Камертон Завесы»). */
export function isKleppaActor(actor) {
  if (!actor) return false;
  if (KLEPPA_RE.test(String(actor.name || ""))) return true;
  if (/wild:kleppa/i.test(String(actor.system?.notes || ""))) return true;
  const items = _iterCollection(actor.items);
  return items.some(it => KLEPPA_ABILITY_RE.test(String(it?.name || "")));
}

/** Есть ли у актора в инвентаре предмет «Вислоухая Клёппа». */
export function hasKleppaItem(actor) {
  if (!actor) return false;
  return _iterCollection(actor.items).some(it => {
    if (!it) return false;
    if (it.type && !["gear", "equipment", "misc", "loot"].includes(it.type)) return false;
    return KLEPPA_RE.test(String(it.name || ""));
  });
}

/** Найти всех присутствующих на сцене Вислоухих Клёпп (токен на сцене, миньон в Свите или предмет в снаряжении). */
export function findKleppaPresencesOnScene(scene) {
  if (!scene) return [];
  const tokens = _iterCollection(scene.tokens);
  const found = [];
  const seenKeys = new Set();

  const pushUnique = (key, entry) => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    found.push(entry);
  };

  for (const tok of tokens) {
    const actor = tok?.actor || (tok?.actorId && globalThis.game?.actors?.get?.(tok.actorId)) || null;
    if (!actor) continue;

    if (isKleppaActor(actor)) {
      pushUnique(`actor:${actor.id || actor.name}`, {
        kleppaName: String(tok.name || actor.name || "Вислоухая Клёппа"),
        kleppaActor: actor,
        ownerActor: actor,
        source: "token"
      });
      continue;
    }

    if (hasKleppaItem(actor)) {
      pushUnique(`item:${actor.id || actor.name}`, {
        kleppaName: "Вислоухая Клёппа",
        kleppaActor: null,
        ownerActor: actor,
        source: "item"
      });
    }

    const links = getLinkedMinions(actor);
    for (const link of links) {
      const mActor = _resolveActorByUuid(link.uuid);
      const isK = KLEPPA_RE.test(String(link.alias || "")) || isKleppaActor(mActor);
      if (!isK) continue;
      pushUnique(`minion:${mActor?.id || link.uuid}`, {
        kleppaName: String(mActor?.name || link.alias || "Вислоухая Клёппа"),
        kleppaActor: mActor || null,
        ownerActor: actor,
        source: "minion"
      });
    }
  }

  return found;
}

/** Распознать Психический Феномен или Варп-Прорыв в HTML-контенте чат-сообщения псайкера. */
export function detectWarpChatEvent(content) {
  const html = String(content || "");
  if (!html) return null;
  if (/class=["'][^"']*\bpsy-peril\b/i.test(html) || /ВАРП-ПРОРЫВ/i.test(html)) {
    return { kind: "peril", label: "Варп-Прорыв псайкера" };
  }
  if (/class=["'][^"']*\bpsy-phenomenon\b/i.test(html) || /Психический Феномен/i.test(html)) {
    return { kind: "phenomenon", label: "Психический Феномен" };
  }
  return null;
}

/**
 * Вычислить реакцию Вислоухой Клёппы на состояние / сдвиг Завесы и Варп-Прорыв.
 */
export function evaluateKleppaVeilSignal({
  total = 0,
  prevTotal = null,
  delta = 0,
  god = "",
  note = "",
  warpEventKind = ""
} = {}) {
  const cur = Number(total) || 0;
  const prev = prevTotal == null ? null : (Number(prevTotal) || 0);
  const d = Number(delta) || (prev == null ? 0 : cur - prev);
  const noteStr = String(note || "").trim();
  const isPerilChat = warpEventKind === "peril";
  const isPhenChat = warpEventKind === "phenomenon";
  const isBreachNote = BREACH_NOTE_RE.test(noteStr);
  const isPhenNote = PHEN_NOTE_RE.test(noteStr);

  const info = veilLevelInfo(cur);
  const godObj = god ? warpGod(god) : null;
  const godNote = godObj
    ? `Оттенок эманации: ${godObj.label} (усики отливают характерным цветом).`
    : "";

  // Реагируем на: Варп-Прорыв/Феномен, истончение Завесы (d > 0), вход на сцену с истончённой Завесой (prev == null && cur >= 1),
  // либо успокоение при возврате Завесы из истончённой в стабильную/освящённую.
  let triggered = false;
  if (isPerilChat || isPhenChat) triggered = true;
  else if (d > 0) triggered = true;
  else if (isBreachNote || (isPhenNote && cur >= 1)) triggered = true;
  else if (prev === null && cur >= 1) triggered = true;
  else if (d < 0 && prev !== null && prev >= 1 && cur <= 0) triggered = true;

  let severity = "stable";
  let badge = "Ровное свечение";
  let color = "#b498df";
  let alertTitle = "Вислоухая Клёппа: Завеса спокойна";
  let behavior = "Усики мерцают ровным сиреневым светом; Клёппа спокойно дремлет на подушке.";
  let mechanicalBonus = "Колебаний Завесы не обнаружено.";

  if (cur >= 5 || /великое пришествие/i.test(noteStr)) {
    severity = "infernal";
    badge = "КРИТИЧЕСКИЙ ВАРП-ПРОРЫВ";
    color = "#ff5c7c";
    alertTitle = "Вислоухая Клёппа: ЭКСТРЕННАЯ ТРЕВОГА — ВАРП-ПРОРЫВ!";
    behavior = "Усики пылают ослепительно-белым с фиолетовыми искрами, зрачки всех четырёх глаз расширены до предела; Клёппа издаёт пронзительный предупреждающий писк, указывает мордочкой на очаг разрыва и прячется за пазуху хозяина.";
    mechanicalBonus = "Точно указано направление очага прорыва. Хозяин: +15 Psyniscience/Awareness, +10 к W против первого Страха от прорыва, защита от внезапного прорыва; в Варп-перелёте +5 к тесту Чувства/Навигации.";
  } else if (isPerilChat || isBreachNote || cur >= 3) {
    severity = "breach";
    badge = isPerilChat ? "ЗАФИКСИРОВАН ВАРП-ПРОРЫВ" : "УГРОЗА ВАРП-ПРОРЫВА";
    color = "#c96bff";
    alertTitle = isPerilChat
      ? "Вислоухая Клёппа: учуяла ВАРП-ПРОРЫВ!"
      : "Вислоухая Клёппа: Завеса рвётся — угроза Варп-Прорыва!";
    behavior = "Все четыре глаза расширяются до черноты, усики искрятся ледяным неоново-фиолетовым, шерсть на загривке дыбом, длинные уши плотно прижаты — Клёппа шипит в сторону разрыва за мгновения до удара Варпа.";
    mechanicalBonus = "Хозяин: +15 к Psyniscience/Awareness на локализацию очага прорыва, +10 к W против первого теста Страха от прорыва и не может быть застигнут врасплох.";
  } else if (isPhenChat || cur >= 1 || d > 0) {
    severity = "tremor";
    badge = isPhenChat ? "ПСИ-ФЕНОМЕН / РЯБЬ ЗАВЕСЫ" : "КОЛЕБАНИЕ ЗАВЕСЫ";
    color = "#5bc0ff";
    alertTitle = isPhenChat
      ? "Вислоухая Клёппа: учуяла Психический Феномен"
      : "Вислоухая Клёппа: усики ловят колебание Завесы";
    behavior = "Биолюминесцентные усики вспыхивают холодным сине-фиолетовым и мелкой дрожью тянутся к источнику возмущения; Клёппа тревожно утыкается мордочкой в хозяина и тихо урчит.";
    mechanicalBonus = "Авто-детекция истончения Завесы / феномена. Хозяин получает +10 к Psyniscience и Awareness на поиск ритуала, псайкера или проклятого предмета.";
  } else if (cur <= -1) {
    severity = "calm";
    badge = "ЗАВЕСА УПЛОТНЕНА / ОСВЯЩЕНА";
    color = "#e6bd64";
    alertTitle = "Вислоухая Клёппа: Завеса уплотнилась";
    behavior = "Усики мягко теплеют золотисто-янтарным светом, уши расслабленно опускаются — Клёппа успокаивается и сворачивается клубочком.";
    mechanicalBonus = "Завеса плотнее базовой; демонам затруднён вход и удержание в Материуме.";
  } else if (d < 0 && prev !== null && prev >= 1) {
    severity = "calm";
    badge = "ЗАВЕСА СТАБИЛИЗИРОВАНА";
    color = "#9fd6a8";
    alertTitle = "Вислоухая Клёппа: рябь Завесы утихла";
    behavior = "Холодные искры на усиках гаснут, сменяясь мягким сиреневым сиянием — непосредственная угроза прорыва миновала.";
    mechanicalBonus = "Завеса вернулась к стабильному уровню (0).";
  }

  return {
    triggered,
    severity,
    badge,
    color,
    alertTitle,
    behavior,
    mechanicalBonus,
    veilLabel: info.label,
    veilTotal: cur,
    delta: d,
    godNote
  };
}

/** Собрать список ID получателей (владельцы Клёппы + ГМы) для шёпота, либо [] (в общий чат, если игроков-владельцев нет). */
export function resolveKleppaRecipients(presences) {
  const users = _iterCollection(globalThis.game?.users);
  if (!users.length) return [];
  const gmIds = new Set(users.filter(u => u?.isGM).map(u => u.id));
  const ownerIds = new Set();

  for (const p of (presences || [])) {
    const own = p?.ownerActor?.ownership || p?.kleppaActor?.ownership || {};
    for (const u of users) {
      if (!u || u.isGM) continue;
      if (Number(own[u.id] ?? 0) >= 3) ownerIds.add(u.id);
    }
  }
  if (!ownerIds.size) return [];
  return Array.from(new Set([...gmIds, ...ownerIds]));
}

/** Собрать экранированный HTML карточки оповещения Вислоухой Клёппы. */
export function buildKleppaAlertCard({ presences = [], signal, note = "", sceneName = "" }) {
  const owners = Array.from(new Set(
    presences.map(p => (p.source === "token" ? p.kleppaName : `${p.kleppaName} (${p.ownerActor?.name || "питомец"})`))
  )).join(", ");
  const veilStr = `${formatSigned(signal.veilTotal)} — ${signal.veilLabel}${signal.delta ? ` (сдвиг ${formatSigned(signal.delta)})` : ""}`;

  const lines = [
    `<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">`
      + `<img src="${esc(KLEPPA_IMG)}" alt="" style="width:40px;height:40px;border-radius:4px;border:1px solid ${esc(signal.color)};object-fit:cover;flex:0 0 auto;"/>`
      + `<div><span style="display:inline-block;padding:1px 6px;border-radius:3px;font-size:10px;font-weight:700;letter-spacing:.06em;background:rgba(20,14,28,.85);border:1px solid ${esc(signal.color)};color:${esc(signal.color)};">${esc(signal.badge)}</span>`
      + `<div style="font-size:11px;opacity:.88;margin-top:2px;"><b>Завеса:</b> ${esc(veilStr)}</div></div></div>`,
    `<strong>Реакция Клёппы:</strong> ${esc(signal.behavior)}`,
    `<strong>Эффект:</strong> ${esc(signal.mechanicalBonus)}`
  ];
  if (signal.godNote) lines.push(`<strong>Эманация Варпа:</strong> ${esc(signal.godNote)}`);
  if (note) lines.push(`<strong>Триггер:</strong> ${esc(note)}`);

  const safeLines = lines.map(l => `<div class="roll-threshold">${l}</div>`).join("");
  const footer = [owners ? `На сцене: ${owners}` : "", sceneName].filter(Boolean).join(" · ");

  return `<div class="wh-roll-result wda-card wda-theme-chaos" style="border-left:3px solid ${esc(signal.color)};">
    <div class="roll-header">${esc(signal.alertTitle)}</div>
    ${safeLines}
    ${footer ? `<div class="roll-threshold wda-card-footer">${esc(footer)}</div>` : ""}
  </div>`;
}

/**
 * Проверить текущую сцену на колебание Завесы / Варп-Прорыв и отправить реакцию Вислоухой Клёппы в чат.
 */
export async function checkSceneKleppaVeilReaction(scene, {
  force = false,
  warpEventKind = "",
  warpNote = ""
} = {}) {
  if (!scene) return { ok: false, reason: "no-scene" };
  if (!isActiveGM()) return { ok: false, reason: "not-active-gm" };

  const veil = readVeilForScene(scene);
  const curTotal = veilTotal(veil);
  const god = String(veil?.god || "");
  const latestLog = Array.isArray(veil?.log) && veil.log.length ? veil.log[0] : null;
  const logTime = latestLog?.time ?? null;
  const logNote = warpNote || String(latestLog?.note || "");
  const logDelta = Number(latestLog?.delta) || 0;
  const anomCount = Array.isArray(veil?.anomalies) ? veil.anomalies.length : 0;

  const sceneKey = scene.id || scene.name || "default";
  const prev = _lastSceneState.get(sceneKey) || null;
  const changed = !prev
    || prev.total !== curTotal
    || prev.god !== god
    || prev.logTime !== logTime
    || prev.anomCount !== anomCount;

  _lastSceneState.set(sceneKey, { total: curTotal, god, logTime, anomCount });

  if (!force && !warpEventKind && !changed) {
    return { ok: false, reason: "unchanged" };
  }

  const presences = findKleppaPresencesOnScene(scene);
  if (!presences.length) return { ok: false, reason: "no-kleppa" };

  const delta = prev ? (curTotal - prev.total) : (logDelta || 0);
  const signal = evaluateKleppaVeilSignal({
    total: curTotal,
    prevTotal: prev ? prev.total : null,
    delta: delta || (logTime !== prev?.logTime ? logDelta : 0),
    god,
    note: logNote,
    warpEventKind
  });

  if (!force && !signal.triggered) {
    return { ok: false, reason: "not-triggered", signal };
  }

  const content = buildKleppaAlertCard({
    presences,
    signal,
    note: logNote,
    sceneName: String(scene.name || "")
  });
  const whisper = resolveKleppaRecipients(presences);

  if (typeof globalThis.ChatMessage?.create === "function") {
    await globalThis.ChatMessage.create({
      speaker: { alias: presences[0]?.kleppaName || "Вислоухая Клёппа" },
      content,
      whisper,
      flags: { [NS]: { kleppaVeilAlert: true, severity: signal.severity, veilTotal: curTotal } }
    });
  }

  return { ok: true, signal, presences, whisper };
}

/** Сбросить кэш последних значений Завесы (для тестов). */
export function resetKleppaVeilState() {
  _lastSceneState.clear();
}

/** Зарегистрировать хуки живого детектора Завесы и Варп-Прорывов Вислоухой Клёппы. */
export function registerKleppaVeilSense() {
  if (_hooksRegistered || typeof globalThis.Hooks?.on !== "function") return;
  _hooksRegistered = true;

  const activeScene = () => globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;

  globalThis.Hooks.on("canvasReady", () => {
    const sc = activeScene();
    if (sc) void checkSceneKleppaVeilReaction(sc);
  });

  globalThis.Hooks.on("updateScene", (scene) => {
    const cur = activeScene();
    if (scene && cur && scene.id === cur.id) {
      void checkSceneKleppaVeilReaction(scene);
    }
  });

  globalThis.Hooks.on("warhammerDbc.sceneNexusRefresh", () => {
    const sc = activeScene();
    if (sc) void checkSceneKleppaVeilReaction(sc);
  });

  globalThis.Hooks.on("createChatMessage", (msg) => {
    if (!isActiveGM()) return;
    if (msg?.flags?.[NS]?.kleppaVeilAlert) return;
    const ev = detectWarpChatEvent(msg?.content);
    if (!ev) return;
    const sc = activeScene();
    if (!sc) return;
    const speakerName = String(msg?.speaker?.alias || "").trim();
    const note = speakerName ? `${ev.label} (${speakerName})` : ev.label;
    void checkSceneKleppaVeilReaction(sc, { warpEventKind: ev.kind, warpNote: note });
  });
}
