// module/constants/relations.mjs
// Константы и чистые хелперы системы связей между персонажами и НПС (Warhammer DBC).

export const RELATION_KINDS = Object.freeze([
  { key: "ally",    label: "Союзник",     short: "Союз",   color: "#4ed69a", icon: "fa-handshake",      desc: "Надёжный соратник или верный боевой товарищ." },
  { key: "patron",  label: "Покровитель", short: "Покр.",  color: "#e6b85c", icon: "fa-crown",          desc: "Влиятельная фигура, заказчик, наставник или лорд." },
  { key: "contact", label: "Контакт",     short: "Конт.",  color: "#69b8ff", icon: "fa-eye",            desc: "Информатор, торговец, связной или полезное знакомство." },
  { key: "bond",    label: "Узы / Свита", short: "Узы",    color: "#c286ff", icon: "fa-link",           desc: "Кровное родство, клятва, личная верность или общая тайна." },
  { key: "neutral", label: "Нейтрал",     short: "Нейтр.", color: "#9aa8bd", icon: "fa-scale-balanced", desc: "Деловые или неопределённые отношения без перевеса." },
  { key: "rival",   label: "Соперник",    short: "Сопер.", color: "#f0944d", icon: "fa-bolt",           desc: "Конкурент, недоверие, спор интересов или натянутый союз." },
  { key: "enemy",   label: "Враг",        short: "Враг",   color: "#e85454", icon: "fa-skull",          desc: "Открытая вражда, кровная месть или смертельная угроза." }
]);

export const RELATION_KIND_MAP = Object.freeze(
  Object.fromEntries(RELATION_KINDS.map(k => [k.key, k]))
);

export const NPC_STATUSES = Object.freeze([
  { key: "alive",   label: "Жив",    color: "#4ed69a", icon: "fa-heart-pulse" },
  { key: "wounded", label: "Ранен",  color: "#e8a84a", icon: "fa-bandage" },
  { key: "missing", label: "Пропал", color: "#8c9bb0", icon: "fa-question" },
  { key: "dead",    label: "Мёртв",  color: "#d94e4e", icon: "fa-skull" }
]);

export const NPC_STATUS_MAP = Object.freeze(
  Object.fromEntries(NPC_STATUSES.map(s => [s.key, s]))
);

export const TRUST_SCALE = Object.freeze([
  { val: -3, label: "Кровная вражда" },
  { val: -2, label: "Враждебность" },
  { val: -1, label: "Недоверие" },
  { val:  0, label: "Нейтрально" },
  { val:  1, label: "Расположение" },
  { val:  2, label: "Доверие" },
  { val:  3, label: "Беззаветная верность" }
]);

export const TRUST_LABEL_MAP = Object.freeze(
  Object.fromEntries(TRUST_SCALE.map(t => [t.val, t.label]))
);

export function relationKindMeta(key) {
  return RELATION_KIND_MAP[key] || RELATION_KIND_MAP.contact;
}

export function npcStatusMeta(key) {
  return NPC_STATUS_MAP[key] || NPC_STATUS_MAP.alive;
}

export function trustLabel(val) {
  const n = Math.max(-3, Math.min(3, Math.round(Number(val) || 0)));
  return TRUST_LABEL_MAP[n] || "Нейтрально";
}

export function formatTrustSigned(val) {
  const n = Math.max(-3, Math.min(3, Math.round(Number(val) || 0)));
  return n > 0 ? `+${n}` : (n < 0 ? `−${Math.abs(n)}` : "0");
}
