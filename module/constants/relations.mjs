// module/constants/relations.mjs
// Константы и чистые хелперы системы связей между персонажами и НПС (Warhammer DBC).

export const RELATION_KINDS = Object.freeze([
  { key: "ally",        label: "Союзник",            short: "Союзник",     color: "#4ed69a", icon: "fa-handshake",         desc: "Надёжный соратник или верный боевой товарищ." },
  { key: "brotherhood", label: "Братство / Клятва",  short: "Братство",    color: "#38d9c0", icon: "fa-shield-halved",     desc: "Боевое братство, клятва крови или нерушимый обет верности." },
  { key: "romance",     label: "Привязанность",      short: "Любовь",      color: "#f06ea8", icon: "fa-heart",             desc: "Романтическая связь, страсть или глубокая личная привязанность." },
  { key: "family",      label: "Родство / Династия", short: "Родство",     color: "#d4a2ff", icon: "fa-sitemap",           desc: "Кровные узы, благородный дом, клан или династическая линия." },
  { key: "mentor",      label: "Наставник / Ученик", short: "Наставник",   color: "#5cc8ff", icon: "fa-graduation-cap",    desc: "Учитель, духовник, магистр ордена или воспитанник." },
  { key: "patron",      label: "Покровитель / Лорд", short: "Покровитель", color: "#e6b85c", icon: "fa-crown",             desc: "Влиятельная фигура, заказчик, инквизитор или сюзерен." },
  { key: "vassal",      label: "Свита / Подчинённый",short: "Свита",       color: "#b5c96b", icon: "fa-user-shield",       desc: "Вассал, телохранитель, слуга или член личной свиты." },
  { key: "bond",        label: "Тайный сговор",      short: "Сговор",      color: "#b87cff", icon: "fa-link",              desc: "Общая тайна, запретный пакт, компромат или негласный союз." },
  { key: "debt",        label: "Долг / Контракт",    short: "Долг",        color: "#f2cc59", icon: "fa-coins",             desc: "Долг жизни, вексель, неоплаченная услуга или деловой контракт." },
  { key: "contact",     label: "Контакт / Связной",  short: "Контакт",     color: "#69b8ff", icon: "fa-eye",               desc: "Информатор, торговец, скупщик, шпион или полезное знакомство." },
  { key: "neutral",     label: "Нейтралитет",        short: "Нейтрал",     color: "#9aa8bd", icon: "fa-scale-balanced",    desc: "Холодные деловые отношения или осторожный нейтралитет." },
  { key: "suspicion",   label: "Подозрение / Надзор",short: "Подозрение",  color: "#e0a458", icon: "fa-magnifying-glass",  desc: "Слежка, проверка лояльности, недоверие или тайное расследование." },
  { key: "rival",       label: "Соперник",           short: "Соперник",    color: "#f08844", icon: "fa-bolt",              desc: "Конкурент, борьба за влияние, ревность или конфликт интересов." },
  { key: "betrayer",    label: "Предатель / Измена", short: "Предатель",   color: "#d9487b", icon: "fa-mask",              desc: "Нарушенная клятва, удар в спину или разорванное доверие." },
  { key: "enemy",       label: "Враг / Месть",       short: "Враг",        color: "#e85454", icon: "fa-skull",             desc: "Открытая вражда, кровная месть или смертельная угроза." }
]);

export const RELATION_KIND_MAP = Object.freeze(
  Object.fromEntries(RELATION_KINDS.map(k => [k.key, k]))
);

export const NPC_STATUSES = Object.freeze([
  { key: "alive",     label: "Жив",               color: "#4ed69a", icon: "fa-heart-pulse" },
  { key: "wounded",   label: "Ранен",             color: "#e8a84a", icon: "fa-bandage" },
  { key: "captive",   label: "В плену / Арест",   color: "#e07b54", icon: "fa-handcuffs" },
  { key: "hiding",    label: "В бегах / В тени",  color: "#69b8ff", icon: "fa-user-secret" },
  { key: "corrupted", label: "Осквернён / Еретик",color: "#b87cff", icon: "fa-biohazard" },
  { key: "missing",   label: "Пропал",            color: "#8c9bb0", icon: "fa-question" },
  { key: "unknown",   label: "Судьба неизвестна", color: "#a39985", icon: "fa-eye-slash" },
  { key: "dead",      label: "Мёртв",             color: "#d94e4e", icon: "fa-skull" }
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
