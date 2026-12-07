// module/helpers/elites.mjs
// Утилиты мульти-элитных архетипов персонажа (Doomsday Core стр. 23: цена ×2^n).
// Не зависит от Foundry globals — безопасно для unit-тестов в Node.

/** Извлечь базовую цену в XP из поля req элитного архетипа. */
export function parseEliteBaseXp(entry) {
  const m = String(entry?.req || "").match(/(\d[\d\s]*)\s*xp/i);
  return m ? Number(m[1].replace(/\s/g, "")) || 0 : 0;
}

/**
 * Нормализованный список элитных архетипов персонажа: [{ name, xp, order }].
 * Читает system.eliteArchetypes[]; если пуст — делает фоллбэк на legacy string system.eliteArchetype.
 */
export function actorEliteEntries(actor) {
  const sys = actor?.system || {};
  const raw = Array.isArray(sys.eliteArchetypes) ? sys.eliteArchetypes : [];
  if (raw.length) {
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const e = raw[i];
      const name = typeof e === "string" ? e.trim() : String(e?.name || "").trim();
      if (!name) continue;
      out.push({
        name,
        xp: Math.max(0, Number(typeof e === "object" ? e?.xp : 0) || 0),
        order: Number.isFinite(Number(e?.order)) ? Number(e.order) : out.length
      });
    }
    if (out.length) return out;
  }
  const legacy = String(sys.eliteArchetype || "").trim();
  if (!legacy) return [];
  const totalSpent = Math.max(0, Number(sys.experience?.spentElite) || 0);
  return [{ name: legacy, xp: totalSpent, order: 0 }];
}

/** Список имён элитных архетипов персонажа. */
export function actorEliteList(actor) {
  return actorEliteEntries(actor).map(e => e.name);
}

/** Проверить наличие элитного архетипа по подстроке или RegExp (учитывает мульти-элиты и legacy). */
export function hasElite(actor, matcher) {
  const list = actorEliteList(actor);
  const legacy = String(actor?.system?.eliteArchetype || "").trim();
  const candidates = legacy && !list.includes(legacy) ? [...list, legacy] : list;
  if (!candidates.length || matcher == null) return false;
  if (matcher instanceof RegExp) return candidates.some(n => matcher.test(n));
  const needle = String(matcher).trim().toLowerCase();
  return candidates.some(n => n.toLowerCase().includes(needle));
}

/** Множитель цены слота элитного архетипа (Core p. 23): 1-й = ×1, 2-й = ×2, 3-й = ×4… */
export function eliteMultiplier(slotIndex) {
  const idx = Math.max(0, Math.floor(Number(slotIndex) || 0));
  return 2 ** idx;
}

/**
 * Итоговая цена в XP для элитного архетипа с учётом слота (×2^n) и особых правил:
 * - Нумен (стр. 21, Fated Path): −1000 XP
 * - Кустодии (Книга Трона Revised, стр. 17): без скидки −500 XP (полная цена)
 * - Обряд Возведения (Книга Трона Revised, гл. III): Дознаватель → Инквизитор стоит 2500 XP без удвоения 2^(k-1)
 */
export function calcEliteXpCost(entry, actor, { slotIndex = null } = {}) {
  const base = parseEliteBaseXp(entry);
  const sys = actor?.system || {};
  const isRiteAscension = /^Инквизитор$/i.test(String(entry?.name || "").trim()) && hasElite(actor, "Дознаватель");
  if (isRiteAscension) return 2500;
  const idx = slotIndex ?? actorEliteList(actor).length;
  const scaled = base * eliteMultiplier(idx);
  const numen = /Нумен/i.test(String(sys.archetype || "")) ? 1000 : 0;
  return Math.max(0, scaled - numen);
}

/** Сформировать сводную строку для legacy-поля system.eliteArchetype. */
export function formatEliteSummary(entries) {
  return (Array.isArray(entries) ? entries : [])
    .map(e => (typeof e === "string" ? e : e?.name || "").trim())
    .filter(Boolean)
    .join(", ");
}
