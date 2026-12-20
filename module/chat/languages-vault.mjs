// module/chat/languages-vault.mjs
// Состояние композера, доступ к настройкам, сбор актёров игрока и Zero-Leak хранилище переводов ГМа.

export const LANG_SYS = "warhammer-dbc";
export const LANG_FLAG_KEY = "whLang";
const MAX_VAULT_ENTRIES = 200;

/** Текущий выбор композера на клиенте (сохраняется на сессию). */
export const composerState = {
  langId: "",        // "" = Обычный (Низкий Готик)
  hideName: false,   // только ГМ: скрывать название языка от незнающих
  minRankBonus: 0    // только ГМ: 0 / 10 / 20
};

/** Отслеживание последнего уровня доступа на клиенте для живой волны при раскрытии ГМом. */
export const seenAccess = new Map();       // messageId -> "none" | "partial" | "full"
/** Клиентский кэш Zero-Leak расшифровок. */
export const vaultCache = new Map();       // messageId -> full plaintext
export const vaultPartialCache = new Map(); // messageId -> scrubbed partialTokens[]

export function getLangSettingSafe(key, fallback) {
  try {
    const v = globalThis.game?.settings?.get?.(LANG_SYS, key);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

export function isLangReducedMotion() {
  try {
    if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return true;
    const mode = getLangSettingSafe("animMode", "full");
    return mode === "off" || mode === "minimal";
  } catch {
    return false;
  }
}

/**
 * Собрать релевантных актёров пользователя для проверки навыка Лингвистики.
 */
export function getUserRelevantActors(user) {
  const g = globalThis.game;
  if (!user || !g) return [];
  const out = [];
  const seen = new Set();
  const push = (a) => {
    if (!a || !a.id || seen.has(a.id)) return;
    seen.add(a.id);
    out.push(a);
  };

  // 1. Контролируемые токены (только для текущего клиента)
  if (user.id === g.user?.id) {
    for (const tok of (globalThis.canvas?.tokens?.controlled ?? [])) {
      if (tok?.actor?.isOwner) push(tok.actor);
    }
  }
  // 2. Закреплённый персонаж игрока
  if (user.character) push(user.character);
  // 3. Персонажи типа character/daemon/demonPrince, которыми владеет игрок (если character не задан или их несколько)
  for (const a of (g.actors?.contents ?? [])) {
    if (!a || !["character", "daemon", "demonPrince"].includes(a.type)) continue;
    try {
      if (a.testUserPermission?.(user, "OWNER")) push(a);
    } catch { /* ignore */ }
  }
  return out;
}

/** Определить активного актёра для говорящего игрока (выбор доступных языков в композере). */
export function getSpeakerActorForComposer() {
  const g = globalThis.game;
  const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).find(t => t?.actor?.isOwner)?.actor;
  if (ctrl) return ctrl;
  if (g?.user?.character) return g.user.character;
  return (g?.actors?.contents ?? []).find(a => a.type === "character" && a.isOwner) ?? null;
}

// ── Zero-Leak Vault (GM user-scoped server setting — НЕ реплицируется игрокам!) ──

function _findLegacyVaultJournal() {
  const col = globalThis.game?.journal;
  if (!col) return null;
  for (const j of col) {
    if (j?.flags?.[LANG_SYS]?.langVaultStore) return j;
  }
  return null;
}

export async function saveVaultEntry(msgId, encodedPayload) {
  if (!globalThis.game?.user?.isGM || !msgId || !encodedPayload) return false;
  try {
    const cur = { ...(getLangSettingSafe("langVaultUser", {}) || {}) };
    cur[msgId] = { p: encodedPayload, t: Date.now() };
    const entries = Object.entries(cur);
    if (entries.length > MAX_VAULT_ENTRIES) {
      entries.sort((a, b) => (a[1]?.t || 0) - (b[1]?.t || 0));
      for (const [k] of entries.slice(0, entries.length - MAX_VAULT_ENTRIES)) delete cur[k];
    }
    await globalThis.game.settings.set(LANG_SYS, "langVaultUser", cur);
    return true;
  } catch (err) {
    console.warn("warhammer-dbc | langVaultUser save failed:", err);
    return false;
  }
}

export function readVaultPayload(msgId) {
  if (!msgId) return "";
  const userVault = getLangSettingSafe("langVaultUser", {}) || {};
  if (userVault[msgId]?.p) return userVault[msgId].p;
  // Фоллбэк только на чтение для старых сообщений (legacy Journal / world setting)
  const j = _findLegacyVaultJournal();
  const fromJournal = j?.flags?.[LANG_SYS]?.langVaultData?.[msgId]?.p;
  if (fromJournal) return fromJournal;
  const legacy = getLangSettingSafe("langVault", {}) || {};
  return legacy[msgId]?.p || "";
}
