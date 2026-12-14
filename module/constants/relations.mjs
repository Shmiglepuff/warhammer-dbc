// module/constants/relations.mjs
// Константы и чистые хелперы системы связей между персонажами и НПС (Warhammer DBC).

export const RELATION_KINDS = Object.freeze([
  { key: "ally",        label: "Союзник",            short: "Союзник",     color: "#4ed69a", icon: "fa-handshake",         desc: "Надёжный соратник или верный боевой товарищ." },
  { key: "brotherhood", label: "Братство / Клятва",  short: "Братство",    color: "#38d9c0", icon: "fa-shield-halved",     desc: "Боевое братство, клятва крови или нерушимый обет верности." },
  { key: "romance",     label: "Привязанность",      short: "Любовь",      color: "#f06ea8", icon: "fa-heart",             desc: "Романтическая связь, страсть или глубокая личная привязанность." },
  { key: "family",      label: "Родство / Династия", short: "Родство",     color: "#d4a2ff", icon: "fa-sitemap",           desc: "Кровные узы, благородный дом, клан или династическая линия." },
  { key: "mentor",      label: "Наставник / Ученик", short: "Наставник",   color: "#5cc8ff", icon: "fa-graduation-cap",    desc: "Учитель, духовник, магистр ордена или воспитанник." },
  { key: "patron",      label: "Покровитель / Лорд", short: "Покровитель", color: "#e6b85c", icon: "fa-crown",             desc: "Влиятельная фигура, заказчик, инквизитор или сюзерен." },
  { key: "vassal",      label: "Свита",              short: "Свита",       color: "#b5c96b", icon: "fa-user-shield",       desc: "Член личной свиты, телохранитель, ближний круг или доверенный спутник." },
  { key: "subordinate", label: "Подчинённый",        short: "Подчинённый", color: "#7cc9a0", icon: "fa-users-gear",        desc: "Слуга, офицер, вассал или подчинённый, обязанный исполнять приказы." },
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

// ── Разделение связей: Официальные vs Личные (−100…+100) + Фракции ──────────

export const RELATION_SCOPES = Object.freeze({
  official: { key: "official", label: "Официальные", short: "Офиц.", icon: "fa-scroll" },
  personal: { key: "personal", label: "Личные",      short: "Личн.", icon: "fa-heart-pulse" }
});

export const PERSONAL_RELATION_KINDS = Object.freeze([
  { key: "friend",    label: "Друзья",    short: "Друзья",    color: "#4ed69a", icon: "fa-handshake",     defaultAffinity:  70, desc: "Искренняя дружба, теплота, взаимная опора и личная верность." },
  { key: "comrade",   label: "Товарищи",  short: "Товарищи",  color: "#38d9c0", icon: "fa-shield-halved", defaultAffinity:  40, desc: "Боевые товарищи и проверенные в деле соратники." },
  { key: "colleague", label: "Коллеги",   short: "Коллеги",   color: "#69b8ff", icon: "fa-briefcase",     defaultAffinity:  15, desc: "Общая служба, ремесло, экипаж или деловое партнёрство." },
  { key: "rival",     label: "Соперники", short: "Соперники", color: "#f08844", icon: "fa-bolt",          defaultAffinity: -30, desc: "Личное соперничество, конкуренция, борьба за влияние и гордость." },
  { key: "enemy",     label: "Враги",     short: "Враги",     color: "#e85454", icon: "fa-skull",         defaultAffinity: -75, desc: "Личная ненависть, кровная месть или непримиримая вражда." }
]);

export const PERSONAL_RELATION_KIND_MAP = Object.freeze(
  Object.fromEntries(PERSONAL_RELATION_KINDS.map(k => [k.key, k]))
);

export const AFFINITY_BANDS = Object.freeze([
  { min:  75, max:  100, key: "devoted",  label: "Беззаветная преданность", color: "#38e0c4" },
  { min:  40, max:   74, key: "warm",     label: "Глубокое доверие",        color: "#4ed69a" },
  { min:  15, max:   39, key: "friendly", label: "Расположение",            color: "#69b8ff" },
  { min: -14, max:   14, key: "neutral",  label: "Нейтрально",              color: "#9aa8bd" },
  { min: -39, max:  -15, key: "cold",     label: "Неприязнь",               color: "#e0a458" },
  { min: -74, max:  -40, key: "hostile",  label: "Враждебность",            color: "#e07052" },
  { min: -100, max: -75, key: "hatred",   label: "Смертельная вражда",      color: "#e84848" }
]);

export function clampAffinity(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-100, Math.min(100, Math.round(n)));
}

export function affinityBand(val) {
  const n = clampAffinity(val);
  return AFFINITY_BANDS.find(b => n >= b.min && n <= b.max) || AFFINITY_BANDS[3];
}

export function affinityLabel(val) {
  return affinityBand(val).label;
}

export function affinityColor(val) {
  return affinityBand(val).color;
}

export function formatAffinitySigned(val) {
  const n = clampAffinity(val);
  return n > 0 ? `+${n}` : (n < 0 ? `−${Math.abs(n)}` : "0");
}

export function trustToAffinity(trust) {
  const n = Math.max(-3, Math.min(3, Math.round(Number(trust) || 0)));
  return clampAffinity(n * 30);
}

export function affinityToTrust(affinity) {
  const n = clampAffinity(affinity);
  return Math.max(-3, Math.min(3, Math.round(n / 30)));
}

export function personalKindMeta(key) {
  return PERSONAL_RELATION_KIND_MAP[key] || PERSONAL_RELATION_KIND_MAP.colleague;
}

export function linkKindMeta(link) {
  if (link?.bondScope === "personal") {
    return personalKindMeta(link.personalKind || link.kind);
  }
  return relationKindMeta(link?.kind);
}

// ── Фракции в Паутине Связей (без создания фиктивных актёров) ───────────────

export const FACTION_ID_PREFIX = "fac_";
export function isFactionNodeId(id) {
  return typeof id === "string" && id.startsWith(FACTION_ID_PREFIX);
}

export const ALIAS_ID_PREFIX = "dup_";
export function isAliasNodeId(id) {
  return typeof id === "string" && id.startsWith(ALIAS_ID_PREFIX);
}

export const LINK_VISIBILITY_MODES = Object.freeze([
  { key: "public",       label: "Видна всем",  short: "Всем",        icon: "fa-eye",       desc: "Видна всем игрокам, кому открыты оба узла." },
  { key: "participants", label: "Тайный пакт", short: "Тайный пакт", icon: "fa-lock",      desc: "Видна только ГМу и двум сторонам этой связи — остальные игроки её не видят." },
  { key: "gm",           label: "Только ГМ",   short: "Только ГМ",   icon: "fa-eye-slash", desc: "Скрытая интрига — видна исключительно мастеру." }
]);

export const LINK_VISIBILITY_MAP = Object.freeze(
  Object.fromEntries(LINK_VISIBILITY_MODES.map(m => [m.key, m]))
);

export function normalizeLinkVisibility(val, gmHidden = false) {
  if (val === "gm" || val === "participants" || val === "public") return val;
  return gmHidden ? "gm" : "public";
}

export const GRAPH_DRAW_COLORS = Object.freeze([
  { key: "gold",    hex: "#e6b85c", label: "Золото" },
  { key: "crimson", hex: "#e85454", label: "Алый" },
  { key: "cyan",    hex: "#5cc8ff", label: "Когитатор" },
  { key: "violet",  hex: "#b87cff", label: "Варп-фиолет" },
  { key: "emerald", hex: "#4ed69a", label: "Изумруд" },
  { key: "rose",    hex: "#f06ea8", label: "Розовый" },
  { key: "bone",    hex: "#f4f1e8", label: "Кость" }
]);

export const FACTION_TYPES = Object.freeze([
  { key: "imperium",     label: "Империум / Администратум", color: "#e6b85c", icon: "fa-landmark" },
  { key: "dynasty",      label: "Вольный Дом / Гильдия",    color: "#d4b464", icon: "fa-crown" },
  { key: "mechanicus",   label: "Адептус Механикус",        color: "#e07a52", icon: "fa-gears" },
  { key: "ecclesiarchy", label: "Экклезиархия / Ордосы",    color: "#d96060", icon: "fa-fire" },
  { key: "cartel",       label: "Синдикат / Картель / Пираты", color: "#b87cff", icon: "fa-skull-crossbones" },
  { key: "xenos",        label: "Ксеносы",                  color: "#4ed69a", icon: "fa-spider" },
  { key: "chaos",        label: "Хаос / Тайный культ",      color: "#d9487b", icon: "fa-sun" },
  { key: "other",        label: "Независимая сила",         color: "#69b8ff", icon: "fa-shield-halved" }
]);

export const FACTION_TYPE_MAP = Object.freeze(
  Object.fromEntries(FACTION_TYPES.map(t => [t.key, t]))
);

export function factionTypeMeta(key) {
  return FACTION_TYPE_MAP[key] || FACTION_TYPE_MAP.other;
}

const _FCR = "systems/warhammer-dbc/assets/rogue-trader/sector/";
export const FACTION_CREST_PRESETS = Object.freeze([
  { label: "Империум / Улей",   img: `${_FCR}role-hive.webp` },
  { label: "Адептус Механикус", img: `${_FCR}role-forge.webp` },
  { label: "Крепость / Флот",   img: `${_FCR}role-fortress.webp` },
  { label: "Экклезиархия",      img: `${_FCR}role-shrine.webp` },
  { label: "Верфь / Гильдия",   img: `${_FCR}role-shipyard.webp` },
  { label: "Картель / Пираты",  img: `${_FCR}role-pirate.webp` },
  { label: "Ксеносы",           img: `${_FCR}role-xenos.webp` },
  { label: "Хаос / Культ",      img: `${_FCR}role-chaos.webp` },
  { label: "Навис / Маяк",      img: `${_FCR}role-beacon.webp` },
  { label: "Агро-дом",          img: `${_FCR}role-agri.webp` }
]);
export const DEFAULT_FACTION_IMG = `${_FCR}role-hive.webp`;
