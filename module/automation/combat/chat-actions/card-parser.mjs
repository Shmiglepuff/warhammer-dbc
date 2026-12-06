// module/automation/combat/chat-actions/card-parser.mjs
// Разбор чат-карточек warhammer-dbc (пороги, провалы, тип карточки, корреляция урона)
// и общие хелперы оценки бросков d100 для модулей чат-действий.

import { NS, getFlag, pluralRu } from "../../core/utils.mjs";

// ── Общие внутренние хелперы оценки бросков (используются соседними модулями) ──

export function degWord(n) {
  return pluralRu(n, "Успех", "Успеха", "Успехов");
}

export function failWord(n) {
  return pluralRu(n, "Провал", "Провала", "Провалов");
}

export function unnaturalForChar(actor, charKey) {
  const s = actor?.system;
  if (!s || !charKey) return 0;
  const k = String(charKey).toLowerCase();
  return Math.max(
    0,
    (Number(s.traitCharBonus?.[k]) || 0)
      - (k === "t" ? (Number(s.daemonicTb) || 0) : 0)
      + (Number(s.pathCharBonus?.[k]) || 0)
      + (Number(s.characteristics?.[k]?.supernatural) || 0)
  );
}

export function critFailThreshold(actor, charKey) {
  const k = String(charKey || "").toLowerCase();
  const poisoned = Boolean(actor?.system?.conditions?.poisoned) && !["t", "inf", "cor"].includes(k);
  return poisoned ? 86 : 96;
}

// ── Разбор текста и DOM чат-карточек ─────────────────────────────────────────

/**
 * Извлечь числовой порог из текста чат-карточки:
 *   • «Порог: 75» / «Порог 60»
 *   • «тест W (45, Команд. +10)» / «тест T (50)»
 *   • «/ 55»
 */
export function parseThresholdFromCardText(text) {
  const txt = String(text || "");
  if (!txt) return null;

  const thrMatch = txt.match(/Порог\s*[:\s]*(-?\d+)/i);
  if (thrMatch) return parseInt(thrMatch[1], 10);

  const testMatch = txt.match(/тест\s+[A-ZА-Я]{1,4}\s*\(\s*(-?\d+)/i);
  if (testMatch) return parseInt(testMatch[1], 10);

  const slashMatch = txt.match(/\b\d+\s*\/\s*(-?\d+)\b/);
  if (slashMatch) return parseInt(slashMatch[1], 10);

  return null;
}

/** Является ли карточка проваленным броском (перебросы вешаются ТОЛЬКО на провалы). */
export function isFailedRollCard(card, cardKind = "", contentText = "") {
  if (!card || typeof card.querySelector !== "function") return false;
  if (card.querySelector(".roll-success")) return false;
  if (card.querySelector(".roll-failure")) return true;
  const txt = String(contentText || card.textContent || "");
  if (cardKind === "pinning" && /,\s*провал(?![а-яё])/i.test(txt)) return true;
  if (cardKind === "bleeding" && /Обескровливание|умирает от потери крови/i.test(txt)) return true;
  return false;
}

/**
 * Чистая корреляция новой карточки урона («Урон → Имя») со списком недавних pre-update снимков.
 * Возвращает `{ actorUuid, snapshotId }` либо `null`.
 */
export function correlateDamageMessageToSnapshot(message, recentSnapshots = [], maxAgeMs = 15000) {
  const content = String(message?.content || "");
  if (!content || /wh-apply-dmg-btn/i.test(content)) return null;
  const headerMatch = content.match(/<div\s+class="roll-header"[^>]*>[\s\S]*?Урон\s*(?:→|->|&rarr;)\s*([^<]+)/i)
    || content.match(/Урон\s*(?:→|->|&rarr;)\s*([^<\n]+)/i);
  if (!headerMatch) return null;
  const targetName = headerMatch[1].trim();
  if (!targetName) return null;

  const now = Number(message?.timestamp) || Date.now();
  for (let i = recentSnapshots.length - 1; i >= 0; i--) {
    const rec = recentSnapshots[i];
    if (!rec || rec.claimed) continue;
    if (Math.abs(now - (Number(rec.ts) || 0)) > maxAgeMs) continue;
    if (rec.actorName === targetName) {
      return { actorUuid: rec.actorUuid, snapshotId: rec.snapshotId };
    }
  }
  return null;
}

/** Определить тип карточки warhammer-dbc для подбора талантов переброса. */
export function detectCardKind(message, htmlText = "") {
  const atkFlag = getFlag(message, NS, "attack");
  if (atkFlag) {
    return atkFlag.charKey === "ws" ? "melee" : "ranged";
  }
  const txt = String(htmlText || message?.content || "");
  if (/Урон\s*(?:→|->|&rarr;)/i.test(txt)) return "damage";
  if (/Парирование/i.test(txt)) return "parry";
  if (/Уклонение/i.test(txt)) return "dodge";
  if (/Кровотечение/i.test(txt)) return "bleeding";
  if (/Подавление/i.test(txt)) return "pinning";
  if (/Тест Страха|Шок/i.test(txt)) return "fear";
  if (/Захват|Борьб/i.test(txt)) return "grapple";
  if (/Морал/i.test(txt)) return "morale";
  return "";
}
