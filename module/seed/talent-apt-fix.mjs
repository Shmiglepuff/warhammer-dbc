// module/seed/talent-apt-fix.mjs
// ════════════════════════════════════════════════════════════════════════
//  Разовая починка 2026-11-22: таланты без склонностей (элитные, расовые,
//  Дары Одержимого, Пути Аэльдари) считались ВРАЖДЕБНЫМИ (0 совпадений).
//  Правило теперь: пустые склонности = «Общая» → нейтральная цена.
//   1) компендиум талантов: пустые склонности → ["general"];
//   2) таланты на актёрах мира и несвязанных токенах — так же;
//   3) купленным (purchased, не выданным ★) пересчитывается system.cost —
//      лишний опыт возвращается сам (spentTalents суммирует cost).
//  Делает активный ГМ один раз (настройка мира talentAptFix).
// ════════════════════════════════════════════════════════════════════════
import { charAptitudeSet, specialTalentCostXP, talentCostXP, dynamicAptKind, virtueCatForItem } from "../constants/advancement.mjs";
import { cultureCat } from "../constants/legions.mjs";
import { affilEntry } from "../constants/loyalist-affiliations.mjs";
import { cultFxOf, talentGroupOf } from "../helpers/talent-utils.mjs";
import { psyRatingTalentCost } from "../helpers/toad-rules.mjs";
import { esc } from "../helpers/html.mjs";
import { withUnlockedPack } from "./libraries/common.mjs";

const NS = "warhammer-dbc";
const VERSION = 1;
const empty = (i) => !(i.system?.aptitudes || []).filter(Boolean).length;

function loyalAffilFriendly(actor, name) {
  const raw = String(actor?.system?.loyalAffil || "");
  if (!raw || !name) return false;
  const idx = raw.indexOf(":");
  if (idx < 0) return false;
  const entry = affilEntry(raw.slice(0, idx), raw.slice(idx + 1));
  if (!entry?.friendly) return false;
  const low = String(name).toLowerCase();
  return String(entry.friendly).split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
    .some(tok => low.includes(tok) || tok.includes(low.split(" / ")[0].trim()));
}

export function registerTalentAptFix() {
  game.settings.register(NS, "talentAptFix", { scope: "world", config: false, type: Number, default: 0 });
}

export async function runTalentAptFix({ force = false } = {}) {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (!force && (game.settings.get(NS, "talentAptFix") || 0) >= VERSION) return;
  let packFixed = 0, itemsFixed = 0, refunded = 0;
  const refundLines = [];
  try {
    const pack = game.packs.get(`${NS}.talents`);
    if (pack) {
      const docs = await pack.getDocuments();
      const upd = docs.filter(d => d.type === "talent" && empty(d)).map(d => ({ _id: d.id, "system.aptitudes": ["general"] }));
      if (upd.length) {
        await withUnlockedPack(pack, async () => {
          await Item.updateDocuments(upd, { pack: pack.collection });
        });
        packFixed = upd.length;
      }
    }
    const actors = [...game.actors];
    for (const sc of game.scenes) for (const t of sc.tokens) if (!t.actorLink && t.actor) actors.push(t.actor);
    for (const a of actors) {
      const apts = charAptitudeSet(a.system?.aptitudes);
      const upd = [];
      let delta = 0;
      for (const it of a.items) {
        if (it.type !== "talent" || !empty(it)) continue;
        const u = { _id: it.id, "system.aptitudes": ["general"] };
        const s = it.system;
        if (s.purchased && !s.granted && !s.aptSource && !dynamicAptKind(it.name) && psyRatingTalentCost(a, it.name) == null) {
          const cultCat = cultureCat("talent", it.name, talentGroupOf(it.name), cultFxOf(a))
            || (loyalAffilFriendly(a, it.name) ? "ally" : null)
            || virtueCatForItem(a, s.god || s.virtue);
          const cost = specialTalentCostXP(a, it.name, it) ?? talentCostXP(s.tier, ["general"], apts, cultCat);
          const curCost = Number(s.cost) || 0;
          if (cost < curCost) { delta += curCost - cost; u["system.cost"] = cost; }
        }
        upd.push(u);
      }
      if (!upd.length) continue;
      await a.updateEmbeddedDocuments("Item", upd, { whAptFix: true });
      itemsFixed += upd.length;
      if (delta) { refunded += delta; refundLines.push(`<b>${esc(a.name)}</b>: ${delta > 0 ? "возвращено" : "доплачено"} ${Math.abs(delta)} xp`); }
    }
    await game.settings.set(NS, "talentAptFix", VERSION);
  } catch (e) { console.error("Warhammer DBC | Починка склонностей талантов:", e); return; }
  if (packFixed || itemsFixed) {
    console.log(`Warhammer DBC | Склонности талантов: компендиум ${packFixed}, у персонажей ${itemsFixed}, опыт ${refunded}.`);
    ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id),
      content: `<div class="wh-roll-result"><div class="roll-header">Склонности талантов исправлены</div>
        <div class="roll-threshold">Таланты без склонностей (элитные, расовые, Дары) теперь «Общие» и стоят по нейтральной цене.</div>
        <div class="roll-threshold">Компендиум: ${packFixed}. У персонажей: ${itemsFixed}.${refundLines.length ? `<br>Пересчитана цена купленных: ${refundLines.join("; ")}.` : ""}</div></div>`
    });
  }
}
