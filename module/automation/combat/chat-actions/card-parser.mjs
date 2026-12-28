import { readNecronHit } from "../../../necrons/hit.mjs";
// module/automation/combat/chat-actions/card-parser.mjs
// Разбор чат-карточек warhammer-dbc (пороги, провалы, тип карточки, корреляция урона)
// и общие хелперы оценки бросков d100 для модулей чат-действий.

import { NS, getFlag, unescapeHtmlEntities } from "../../core/utils.mjs";
import {
  degWord,
  failWord,
  unnaturalForChar,
  critFailThreshold
} from "../../core/rules-math.mjs";

// ── Общие внутренние хелперы оценки бросков (реэкспорт из core/rules-math.mjs) ──

export { degWord, failWord, unnaturalForChar, critFailThreshold };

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
  const vKind = String(card.dataset?.whVerdictKind || "");
  const hasFail = Boolean(card.querySelector(".roll-failure"))
    || vKind === "fail" || vKind === "fumble"
    || Boolean(card.querySelector(".wh-vx-well.is-fail, .wh-vx-well.is-fumble"));
  const hasSuccess = Boolean(card.querySelector(".roll-success"))
    || vKind === "ok" || vKind === "crit"
    || Boolean(card.querySelector(".wh-vx-well.is-ok, .wh-vx-well.is-crit"));
  const txt = String(contentText || card.textContent || "");

  // Смешанные карточки «Конец Хода» могут содержать одновременно .roll-success и .roll-failure
  if (hasFail && hasSuccess) {
    if (cardKind === "bleeding") return /Обескровливание|умирает от потери крови/i.test(txt);
    if (cardKind === "pinning") return /Подавление[^.\n]*,\s*провал(?![а-яё])/i.test(txt);
    return true;
  }
  if (hasFail) return true;
  if (hasSuccess) {
    // На смешанной карточке «Конец Хода» кровотечение может не иметь .roll-failure, но указывать Обескровливание
    if (cardKind === "bleeding" && /Обескровливание|умирает от потери крови/i.test(txt)) return true;
    return false;
  }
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
  const targetName = unescapeHtmlEntities(headerMatch[1].trim());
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
  if (getFlag(message, NS, "psyCast")) return "psy";

  const txt = String(htmlText || message?.content || "");
  const headerRaw = txt.match(/<div\s+class="roll-header"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || "";
  const header = unescapeHtmlEntities(headerRaw.replace(/<[^>]*>/g, " ")).trim();
  const primary = header || txt;

  if (/Урон\s*(?:→|->|&rarr;)/i.test(primary)) return "damage";
  if (/Психотест|Психосила|Манифестац/i.test(primary)) return "psy";
  if (/Парирование/i.test(primary)) return "parry";
  if (/Уклонение/i.test(primary)) return "dodge";

  // Сводная карточка «Конец Хода»: приоритет секции, в которой реально зафиксирован провал
  if (/Конец\s+Хода/i.test(primary)) {
    if (/Обескровливание|умирает от потери крови/i.test(txt)) return "bleeding";
    if (/Подавление[^.\n]*,\s*провал(?![а-яё])/i.test(txt)) return "pinning";
    if (/Кровотечение/i.test(txt)) return "bleeding";
    if (/Подавление/i.test(txt)) return "pinning";
  }

  if (/Кровотечение/i.test(primary)) return "bleeding";
  if (/Подавление/i.test(primary)) return "pinning";
  if (/Тест Страха|(?:^|[^а-яёa-z-])Шок/i.test(primary) && !/Варп[-\s]*Шок/i.test(primary)) return "fear";
  if (/Захват|Борьб/i.test(primary)) return "grapple";
  if (/Морал/i.test(primary)) return "morale";

  // Фоллбэк по полному телу только если заголовок отсутствует или общий
  if (!header) return "";
  if (/Психотест/i.test(txt)) return "psy";
  if (/Обескровливание|умирает от потери крови/i.test(txt)) return "bleeding";
  if (/Подавление[^.\n]*,\s*провал(?![а-яё])/i.test(txt)) return "pinning";
  return "";
}

/**
 * Чистый разбор data-атрибутов кнопки `.wh-apply-dmg-btn` (совместим с dataset.mjs
 * и поддерживает атрибуты особых свойств оружия/психосил).
 */
export function parseDamageButtonDataset(ds = {}) {
  const d = ds || {};
  const distortionRating = parseInt(d.distortionRating ?? d.distortion ?? "0", 10) || 0;
  const rawBasePen = d.basePenetration;
  const basePenetration = (rawBasePen !== undefined && rawBasePen !== null && rawBasePen !== "" && Number.isFinite(Number(rawBasePen)))
    ? Math.max(0, Math.trunc(Number(rawBasePen)))
    : undefined;
  const out = {
    rawDamage:           parseInt(d.damage ?? "0", 10) || 0,
    penetration:         parseInt(d.penetration ?? "0", 10) || 0,
    damageType:          d.damageType || "impact",
    hitLocation:         d.hitLocation || "Торс",
    side:                d.vehicleSide || "",
    weaponName:          d.weaponName || "",
    attackerName:        d.attacker || "",
    attackerTokenUuid:   d.attackerToken || "",
    felling:             parseInt(d.felling ?? "0", 10) || 0,
    primitive:           d.primitive === "1",
    ignoreShield:        d.ignoreShield === "1",
    ignoreDome:          d.ignoreDome === "1",
    ignoreHandShield:    d.ignoreHandShield === "1",
    ignoreArmor:         d.ignoreArmor === "1",
    warpSoak:            d.warpSoak === "1",
    lance:               d.lance === "1",
    powerField:          d.powerField === "1",
    melta:               d.melta === "1",
    meltaDoubled:        d.meltaDoubled === "1",
    calledShot:          d.calledShot === "1",
    deflagrate:          d.deflagrate === "1",
    sanctified:          d.sanctified === "1",
    force:               d.force === "1",
    tainted:             d.tainted === "1",
    isDaemon:            d.isDaemon === "1",
    template:            d.template === "1",
    extreme:             d.extreme === "1",
    extremeLevel:        parseInt(d.extremeLevel ?? "0", 10) || 0,
    ignoreDeflector:     d.ignoreDeflector === "1",
    pointBlank:          d.pointBlank === "1",
    devastating:         parseInt(d.devastating ?? "0", 10) || 0,
    hordeHits:           parseInt(d.hordeHits ?? "0", 10) || 0,
    meleeSize:           d.meleeSize !== undefined && d.meleeSize !== "" ? (parseInt(d.meleeSize, 10) || 0) : -99,
    subtype:             d.subtype || d.damageSubtype || "",
    cover:               parseInt(d.cover ?? "0", 10) || 0,
    blastHit:            d.blast === "1",
    helpless:            d.helpless === "1",
    critBonus:           parseInt(d.critBonus ?? "0", 10) || 0,
    shieldRatingPenalty: parseInt(d.shieldRatingPenalty ?? "0", 10) || 0,
    stunOnly:            d.stunOnly === "1",
    changeRating:        parseInt(d.changeRating ?? "0", 10) || 0,
    baneRating:          parseInt(d.baneRating ?? "0", 10) || 0,
    distortionRating,
    distortion:          distortionRating >= 1,
    unsoakable:          d.unsoakable === "1"
  };
  if (basePenetration !== undefined) out.basePenetration = basePenetration;
  Object.assign(out,readNecronHit(d));
  return out;
}
