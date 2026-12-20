// module/sheets/demon-prince-sheet.mjs
// Лист Демон-Принца — производный от листа персонажа (шапка-апофеоз, Фавор, Истинное Имя).
// Покупка/жертвование Даров вынесены в demon-prince/gifts.mjs, манифестация и Возвышение — в demon-prince/ascension.mjs.

import { evalTest, testOpts } from "../../helpers/test.mjs";
import {
  DP_GODS, dpGodMeta, DP_ASCENSION, DP_IMMORTALITY, DP_RETINUE,
  DP_FAVOR_RULES, dpGiftsFor, dpGiftCost, DP_GIFT_NOTE,
  dpDivineTrait, DEMON_FORMS, DEMON_KEY_TRAITS, DEMON_WEAPON_PROPS, dpManifest
} from "../../constants/demon-prince.mjs";
import { infamyContext } from "../../apps/infamy-points.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { DP_AUTO_GIFTS, buyDemonPrinceGift, sacrificeDemonPrinceGift } from "./gifts.mjs";
import {
  dpVeilSteps,
  rollDemonPrinceManifestation,
  performDemonPrinceAscension,
  undoDemonPrinceAscension
} from "./ascension.mjs";

// v13+/v14: FilePicker живёт в foundry.applications.apps (берём реализацию лениво — её могут подменить модули).
const FilePicker = class { constructor(o) { return new foundry.applications.apps.FilePicker.implementation(o); } };

class DemonPrinceRuntimeMethods {

  async _buildDemonPrinceContext(context) {
    const s = this.actor.system;
    const dp = s.dp || {};

    const inf = context.chars?.find(c => c.key === "inf");
    if (inf) inf.label = "Бесчестие";

    const godKey = s.allegiance || "undivided";
    const god = dpGodMeta(godKey);
    god.divine = dpDivineTrait(godKey);
    const gifts = Array.isArray(dp.gifts) ? dp.gifts : [];
    const ownedByKey = {};
    for (const g of gifts) ownedByKey[g.key] = (ownedByKey[g.key] || 0) + 1;

    const registry = dpGiftsFor(godKey).map(g => {
      const owned = ownedByKey[g.key] || 0;
      const next = dpGiftCost(g, owned);
      return {
        ...g,
        owned,
        nextCost: next,
        costLabel: g.variable ? "X" : String(next),
        affordable: g.variable ? (dp.favor || 0) > 0 : (dp.favor || 0) >= next,
        blocked: !!(g.unique && owned),
        auto: DP_AUTO_GIFTS.has(g.key)
      };
    });

    const formKey = s.form || "trueForm";
    const wb = s.characteristics?.wp?.bonus ?? 0;
    const infb = s.characteristics?.inf?.bonus ?? 0;
    const thinSteps = dpVeilSteps(this.actor);
    const man = dpManifest(formKey, wb, infb, thinSteps);

    const favor = Math.max(0, Number(dp.favor) || 0);
    context.dp = {
      god, godKey, favor,
      customImg: !DP_SIGILS.has(this.actor.img), img: this.actor.img,
      forms: DEMON_FORMS.map(f => ({ key: f.key, label: f.label, selected: f.key === formKey })),
      formKey,
      formMeta: DEMON_FORMS.find(f => f.key === formKey) || null,
      manifest: man ? {
        formulaText: `${man.formula} + (2×W.b − Inf.b = ${2 * wb - infb}), мин. ${man.min}`,
        unit: man.unit, note: man.note
      } : null,
      thinSteps,
      keyTraits: DEMON_KEY_TRAITS,
      weaponProps: DEMON_WEAPON_PROPS,
      ascended: !!dp.ascended,
      infamy: infamyContext(this.actor, godKey, {
        ip: Math.max(0, Math.min(this._infamyMax, Number(dp.ip) || 0)),
        ipMax: this._infamyMax, showCounter: true
      }),
      favorPips: Array.from({ length: Math.max(favor, 1) }, (_, i) => i < favor),
      godOptions: DP_GODS.map(g => ({ key: g.key, label: g.label, selected: g.key === godKey })),
      trueName: s.trueName || "",
      trueNameKnown: !!s.trueNameKnown,
      syllables: Math.max(0, Number(dp.syllables) || 0),
      sylRunes: Array.from((god.runes || "⛧").repeat(3)).filter(ch => ch.trim()).slice(0, Math.max(0, Number(dp.syllables) || 0)),
      instability: s.instabilityRating ?? 1,
      banished: !!dp.banished,
      trueFormDesc: dp.trueFormDesc || "",
      mortalName: dp.mortalName || "",
      anointed: dp.anointed || "",
      retinueNotes: dp.retinueNotes || "",
      gifts: gifts.map(g => ({ ...g, xLabel: g.x ? ` (X=${g.x})` : "" })),
      giftsCommon: registry.filter(g => g.god === "common"),
      giftsGod: registry.filter(g => g.god !== "common"),
      ascension: DP_ASCENSION,
      immortality: DP_IMMORTALITY,
      retinue: DP_RETINUE,
      favorRules: DP_FAVOR_RULES,
      giftNote: DP_GIFT_NOTE,
      showPsy: !!s.isPsyker
    };
    context.fateMenuOpen = Boolean(this._fateMenuOpen);
    return context;
  }

  _activateDemonPrinceListeners(html) {
    if (!this.isEditable) return;
    html.find(".dp-favor-plus").click(() => this._changeFavor(+1));
    html.find(".dp-favor-minus").click(() => this._changeFavor(-1));
    html.find(".dp-sigil").on("click", () => {
      const FP = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
      const fp = new FP({ type: "image", current: this.actor.img, callback: p => this._setAvatar(p) });
      if (typeof fp.browse === "function") fp.browse();
      else fp.render({ force: true });
    });
    html.find(".dp-sigil").on("contextmenu", ev => { ev.preventDefault(); this._setAvatar(dpGodMeta(this.actor.system.allegiance || "undivided").sigil); });
    html.find(".dp-instability-btn").click(() => this._rollInstability());
    html.find(".dp-favor-infamy-btn").click(() => this._favorToInfamy());
    html.find(".dp-favor-escape-btn").click(() => this._favorEscape());
    html.find(".dp-ascend-favor-btn").click(() => this._ascensionFavor());
    html.find(".dp-gift-buy").click(ev => this._buyGift(ev));
    html.find(".dp-gift-sacrifice").click(ev => this._sacrificeGift(ev));
    html.find(".dp-manifest-btn").click(() => this._rollManifestation());
    html.find(".dp-ascend-btn").click(() => this._performAscension());
    html.find(".dp-unascend-btn").click(() => this._undoAscension());
  }

  get _showPatronPicker() { return false; }
  get _infamyPath() { return "system.dp.ip"; }
  get _infamyMax()  { return Math.max(0, this.actor.system.characteristics?.inf?.bonus ?? 0); }
  get _infamyShowCounter() { return true; }
  get _infamyKey()  { return this.actor.system.allegiance || "undivided"; }
  _infamyMeta()     { const g = this._god; return { gc: g.color, gc2: g.gc2, sigil: g.sigil }; }

  get _god() { return dpGodMeta(this.actor.system.allegiance || "undivided"); }

  async _dpCard(title, lines) {
    const g = this._god;
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-dp-card" style="--gc:${g.color};--gc2:${g.gc2};">
          <div class="wh-dp-card-h"><span class="wh-dp-card-sigil" style="-webkit-mask:url('${g.sigil}') center/contain no-repeat;mask:url('${g.sigil}') center/contain no-repeat;"></span>${title}</div>
          ${lines.map(l => `<div class="wh-dp-card-r">${l}</div>`).join("")}
        </div>`
    }, rollMode));
  }

  async _setAvatar(path) {
    const custom = !DP_SIGILS.has(path);
    const tint = custom ? null : dpGodMeta(this.actor.system.allegiance || "undivided").color;
    await this.actor.update({ img: path, "prototypeToken.texture.src": path, "prototypeToken.texture.tint": tint });
    const byScene = new Map();
    for (const t of this.actor.getActiveTokens()) {
      const doc = t?.document;
      const sc = doc?.parent ?? t?.scene;
      if (!doc?.id) continue;
      if (sc?.updateEmbeddedDocuments) {
        let list = byScene.get(sc);
        if (!list) { list = []; byScene.set(sc, list); }
        list.push({ _id: doc.id, "texture.src": path, "texture.tint": tint });
      } else {
        await doc.update({ "texture.src": path, "texture.tint": tint });
      }
    }
    for (const [sc, updates] of byScene) await sc.updateEmbeddedDocuments("Token", updates);
  }

  async _changeFavor(delta) {
    const cur = Math.max(0, Number(this.actor.system.dp?.favor) || 0);
    await this.actor.update({ "system.dp.favor": Math.max(0, cur + delta) });
  }

  async _ascensionFavor() {
    const infTotal = this.actor.system.characteristics?.inf?.total ?? 0;
    const favor = Math.floor(infTotal / 20);
    await this.actor.update({ "system.dp.favor": favor });
    await this._dpCard(`⛧ АПОФЕОЗ — ${esc(this.actor.name)}`, [
      `Смертная оболочка сброшена. Бесчестие <b>${infTotal}</b> → <b>${favor}</b> Фавора (1 за каждые полные 20).`,
      `<i>Плоть — лишь глина в руках ${this._god.key === "undivided" ? "Пантеона" : esc(this._god.gen)}.</i>`
    ]);
  }

  async _rollInstability() {
    const wp = this.actor.system.characteristics?.wp?.total ?? 0;
    const rating = this.actor.system.instabilityRating ?? 1;
    const roll = await new Roll("1d100").evaluate();
    const { success, deg } = evalTest(roll.total, wp, testOpts(this.actor, "wp"));
    const g = this._god;
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-dp-card" style="--gc:${g.color};--gc2:${g.gc2};">
          <div class="wh-dp-card-h">🌀 Тест Нестабильности — ${esc(this.actor.name)}</div>
          <div class="wh-dp-card-r">Сила Воли: <b>${wp}</b> · Warp Instability (${rating})</div>
          <div class="wh-dp-card-r">Бросок: <b>${roll.total}</b> — ${success
            ? `<span class="ok">Реальность держится — ${deg} ст.</span>`
            : `<span class="bad">Дестабилизация — ${deg} ст.: варп-урон / изгнание в Варп (по решению ГМа).</span>`}</div>
        </div>`,
      rolls: [roll], sound: CONFIG.sounds.dice
    }, rollMode));
  }

  async _favorToInfamy() {
    const favor = Math.max(0, Number(this.actor.system.dp?.favor) || 0);
    if (favor < 1) return ui.notifications.warn("Нет Фавора.");
    const inf = this.actor.system.characteristics?.inf ?? {};
    const total = inf.total ?? 0;
    if (total >= 60) return ui.notifications.warn("Бесчестие уже 60 или выше — обмен Фавора недоступен.");
    const gain = Math.min(10, 60 - total);
    await this.actor.update({
      "system.dp.favor": favor - 1,
      "system.characteristics.inf.base": (Number(inf.base) || 0) + gain
    });
    await this._dpCard(`👑 Фавор → Бесчестие — ${esc(this.actor.name)}`, [
      `Потрачен 1 Фавор: Бесчестие +${gain} (до максимума в 60).`,
      "Фавор Бога обменян на славу среди Разрушительных Сил."
    ]);
  }

  async _favorEscape() {
    const favor = Math.max(0, Number(this.actor.system.dp?.favor) || 0);
    if (favor < 1) return ui.notifications.warn("Нет Фавора.");
    await this.actor.update({ "system.dp.favor": favor - 1, "system.dp.banished": false });
    await this._dpCard(`🜏 Спасение Патрона — ${esc(this.actor.name)}`, [
      "Потрачен 1 Фавор: вместо изгнания в Варп Принц переносится в безопасное место.",
      "Бесчестие не теряется."
    ]);
  }

  _buyGift(ev)          { return buyDemonPrinceGift(this, ev); }
  _sacrificeGift(ev)    { return sacrificeDemonPrinceGift(this, ev); }
  _rollManifestation()  { return rollDemonPrinceManifestation(this); }
  _performAscension()   { return performDemonPrinceAscension(this); }
  _undoAscension()      { return undoDemonPrinceAscension(this); }
}

const DP_SIGILS = new Set(DP_GODS.map(g => dpGodMeta(g.key).sigil));


const _mixed = new WeakSet();
export function attachDemonPrinceMixins(SheetClass) {
  if (!SheetClass?.prototype || _mixed.has(SheetClass.prototype)) return;
  _mixed.add(SheetClass.prototype);
  const descs = Object.getOwnPropertyDescriptors(DemonPrinceRuntimeMethods.prototype);
  delete descs.constructor;
  for (const [k, d] of Object.entries(descs)) {
    if (Object.prototype.hasOwnProperty.call(SheetClass.prototype, k)) continue;
    Object.defineProperty(SheetClass.prototype, k, d);
  }
}
export function buildDemonPrinceContext(sheet, context) {
  attachDemonPrinceMixins(sheet.constructor);
  return sheet._buildDemonPrinceContext(context);
}
export function activateDemonPrinceListeners(sheet, html) {
  attachDemonPrinceMixins(sheet.constructor);
  return sheet._activateDemonPrinceListeners(html);
}
