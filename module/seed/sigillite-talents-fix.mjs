// module/seed/sigillite-talents-fix.mjs
// ════════════════════════════════════════════════════════════════════════
//  Разовое обновление талантов и трейта элитного архетипа
//  «Последователь Ордена Сигиллитов» («Жабья Книга Псайкеров», актуальная
//  редакция Google Doc):
//   1) компендиумы warhammer-dbc.talents и warhammer-dbc.traits — заменяет
//      устаревшие записи «Книги Трона» (tier 1, I 50, старые описания) на
//      канонические tier 3 с богами (Тзинч / Слаанеш / Нургл) и текстами;
//   2) обновляет те же таланты и трейт у всех готовых актёров мира и
//      несвязанных токенов (не трогая потраченный опыт, флаги и заметки).
//  Выполняется активным ГМом один раз (настройка мира sigilliteTalentsFix).
// ════════════════════════════════════════════════════════════════════════
import { TOAD_ELITES } from "../constants/toad-extra.mjs";
import { invalidatePack } from "../helpers/pack-cache.mjs";
import { withUnlockedPack } from "./libraries/common.mjs";

const NS = "warhammer-dbc";
const VERSION = 2;
const SIGILLITE_NAME = "Последователь Ордена Сигиллитов";
const SPEC_LABEL = `Элитный архетип: ${SIGILLITE_NAME}`;

const normKey = (s) => String(s || "").split("/")[0].trim().toLowerCase().replace(/\s+/g, " ");

/** Собрать эталонные словари талантов (6) и трейта (1) Сигиллитов из TOAD_ELITES. */
export function buildSigilliteCanonicalMaps() {
  const arch = TOAD_ELITES.find(e => e.name === SIGILLITE_NAME);
  const talentsByEn = new Map();
  const traitsByEn = new Map();
  if (!arch) return { talentsByEn, traitsByEn };
  for (const [name, tier, req, benefit, god, apts] of (arch.talents || [])) {
    talentsByEn.set(normKey(name), {
      name,
      tier: Number(tier) || 3,
      requirement: String(req || ""),
      benefit: String(benefit || ""),
      god: String(god || ""),
      aptitudes: Array.isArray(apts) && apts.length ? [...apts] : ["general"],
      specialization: SPEC_LABEL
    });
  }
  for (const [name, benefit] of (arch.traits || [])) {
    traitsByEn.set(normKey(name), {
      name,
      benefit: String(benefit || ""),
      source: SPEC_LABEL
    });
  }
  return { talentsByEn, traitsByEn };
}

/** Вычислить патч обновления для одного документа talent/trait Сигиллита (или null, если уже актуален). */
export function diffSigilliteDoc(doc, { talentsByEn, traitsByEn }) {
  if (!doc) return null;
  const key = normKey(doc.name);
  if (!key) return null;
  const sys = doc.system || {};

  if (doc.type === "talent" && talentsByEn.has(key)) {
    const want = talentsByEn.get(key);
    const upd = {};
    if (doc.name !== want.name) upd.name = want.name;
    if (Number(sys.tier) !== want.tier) upd["system.tier"] = want.tier;
    if (String(sys.requirement || "") !== want.requirement) upd["system.requirement"] = want.requirement;
    if (String(sys.benefit || "") !== want.benefit) upd["system.benefit"] = want.benefit;
    if (String(sys.description || "") !== "") upd["system.description"] = "";
    if (String(sys.god || "") !== want.god) upd["system.god"] = want.god;
    if (String(sys.specialization || "") !== want.specialization) upd["system.specialization"] = want.specialization;
    const curApts = Array.isArray(sys.aptitudes) ? sys.aptitudes.filter(Boolean) : [];
    if (curApts.join(",") !== want.aptitudes.join(",")) upd["system.aptitudes"] = [...want.aptitudes];
    return Object.keys(upd).length ? { _id: doc.id, ...upd } : null;
  }

  if (doc.type === "trait" && traitsByEn.has(key)) {
    const want = traitsByEn.get(key);
    const upd = {};
    if (doc.name !== want.name) upd.name = want.name;
    if (String(sys.benefit || "") !== want.benefit) upd["system.benefit"] = want.benefit;
    if (String(sys.description || "") !== "") upd["system.description"] = "";
    if (String(sys.source || "") !== want.source) upd["system.source"] = want.source;
    return Object.keys(upd).length ? { _id: doc.id, ...upd } : null;
  }

  return null;
}

export function registerSigilliteTalentsFix() {
  game.settings.register(NS, "sigilliteTalentsFix", { scope: "world", config: false, type: Number, default: 0 });
}

export async function runSigilliteTalentsFix({ force = false } = {}) {
  if (!game?.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) {
    return { packUpdated: 0, actorItemsUpdated: 0, skipped: true };
  }
  if (!force && (game.settings.get(NS, "sigilliteTalentsFix") || 0) >= VERSION) {
    return { packUpdated: 0, actorItemsUpdated: 0, skipped: true };
  }

  const maps = buildSigilliteCanonicalMaps();
  let packUpdated = 0;
  let actorItemsUpdated = 0;

  try {
    for (const packId of [`${NS}.talents`, `${NS}.traits`]) {
      const pack = game.packs.get(packId);
      if (!pack) continue;
      const docs = await pack.getDocuments();
      const updates = docs.map(d => diffSigilliteDoc(d, maps)).filter(Boolean);
      if (updates.length) {
        await withUnlockedPack(pack, async () => {
          await Item.updateDocuments(updates, { pack: pack.collection });
        });
        invalidatePack(pack.collection);
        packUpdated += updates.length;
      }
    }

    const actors = [...(game.actors || [])];
    for (const sc of (game.scenes || [])) {
      for (const t of (sc.tokens || [])) {
        if (!t.actorLink && t.actor) actors.push(t.actor);
      }
    }
    for (const actor of actors) {
      const updates = [...(actor.items || [])].map(it => diffSigilliteDoc(it, maps)).filter(Boolean);
      if (!updates.length) continue;
      await actor.updateEmbeddedDocuments("Item", updates, { whSigilliteFix: true });
      actorItemsUpdated += updates.length;
    }

    await game.settings.set(NS, "sigilliteTalentsFix", VERSION);
  } catch (e) {
    console.error("Warhammer DBC | Обновление талантов Сигиллитов:", e);
    return { packUpdated, actorItemsUpdated, error: e };
  }

  if (packUpdated || actorItemsUpdated) {
    console.log(`Warhammer DBC | Таланты Сигиллитов обновлены: компендиумы ${packUpdated}, у персонажей ${actorItemsUpdated}.`);
    if (globalThis.ChatMessage?.create) {
      ChatMessage.create({
        whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id),
        content: `<div class="wh-roll-result"><div class="roll-header">Таланты Сигиллитов обновлены</div>
          <div class="roll-threshold">Синхронизированы все 6 талантов и черта «Магия Сигиллитов» (Уровень 3, Боги: Тзинч / Слаанеш / Нургл, актуальные тексты).</div>
          <div class="roll-threshold">Компендиумы: <b>${packUpdated}</b> · Персонажи: <b>${actorItemsUpdated}</b>.</div></div>`
      });
    }
  }
  return { packUpdated, actorItemsUpdated };
}
