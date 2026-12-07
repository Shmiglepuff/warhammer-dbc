// module/sheets/daemon-sheet.mjs
// Лист демона — производный от листа персонажа (та же машинерия характеристик/
// боя/способностей), но с демонической шапкой (сигил бога, ранг, форма,
// Нестабильность, Истинное Имя) и урезанным набором вкладок.

import { evalTest } from "../helpers/test.mjs";
import { WarhammerCharacterSheet } from "./actor-sheet.mjs";
import { DEMON_ALLEGIANCES, DEMON_RANKS, DEMON_FORMS, DEMON_WEAPON_PROPS, DEMON_KEY_TRAITS,
         DEMON_LOCI, HERALD_GIFTS, GREATER_GIFTS, favorBudget, veilManifestStep,
         allegianceMeta, formDuration } from "../constants/demon-mechanics.mjs";
import { infamyContext } from "../apps/infamy-points.mjs";
import { sceneVeilTotal } from "../apps/veil.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import { WhDialog as Dialog } from "../helpers/dialog.mjs";
// v13+/v14: FilePicker живёт в foundry.applications.apps (берём реализацию лениво — её могут подменить модули).
const FilePicker = class { constructor(o) { return new foundry.applications.apps.FilePicker.implementation(o); } };

export class WarhammerDaemonSheet extends WarhammerCharacterSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "daemon", "wh-holo", "wh-daemon"],
      template: "systems/warhammer-dbc/templates/actor/daemon-sheet.hbs",
      width: 940, height: 900,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "stats" }]
    });
  }

  // Очки Бесчестия Герольдов / Высших демонов (Книга Хаоса, стр. 26: Inf.b, без Чудесного Спасения от изгнания).
  get _infamyEnabled() { return ["herald", "greater", "prince", "lord"].includes(this.actor.system.rank); }
  get _infamyPath()    { return "system.infamyPoints"; }
  get _infamyMax()     { return Math.max(1, Number(this.actor.system.characteristics?.inf?.bonus) || 0); }
  get _infamyShowCounter() { return true; }
  get _infamyLoyal()   { return false; }
  get _infamyKey()     { return this.actor.system.allegiance || "undivided"; }
  _infamyMeta() {
    const a = allegianceMeta(this._infamyKey);
    return { gc: a.color, gc2: a.gc2, sigil: a.sigil };
  }

  getData() {
    const context = super.getData();
    const s = this.actor.system;

    // У демонов Inf — это Бесчестие (независимо от alignment).
    const inf = context.chars?.find(c => c.key === "inf");
    if (inf) inf.label = "Бесчестие";

    const alg = allegianceMeta(s.allegiance || "undivided");
    const isKhorne = alg.key === "khorne";
    const isTzeentch = alg.key === "tzeentch";
    const rank = s.rank || "lesser";
    const form = s.form || "trueForm";
    const veil = sceneVeilTotal(canvas?.scene);
    const vStep = veilManifestStep(form, veil);
    const infVal = Number(s.characteristics?.inf?.total ?? s.characteristics?.inf?.base) || 0;
    const wpVal  = Number(s.characteristics?.wp?.total ?? s.characteristics?.wp?.base) || 0;

    // Полоса Очков Бесчестия для Герольдов / Высших демонов
    if (this._infamyEnabled) {
      const ip = Math.max(0, Number(s.infamyPoints) || 0);
      context.infamy = infamyContext(this.actor, alg.key, { ip, ipMax: this._infamyMax, showCounter: true, loyal: false });
      context.infamy.daemonNote = "Нельзя тратить Inf на Чудесное Спасение и Божественную Защиту от изгнания в Варп.";
    } else {
      context.infamy = null;
    }

    // Локус Герольда (радиус ½W м)
    const lociList = DEMON_LOCI[alg.key] || DEMON_LOCI.undivided;
    const activeLocusKey = s.activeLocus || "";
    const activeLocus = lociList.find(l => l.key === activeLocusKey) || null;
    const showLocus = ["herald", "prince", "lord"].includes(rank);

    // Фавор и Дары (Герольд: Inf×150, Высший: Inf×50)
    const favBudget = favorBudget(rank, infVal);
    const ownedGifts = Array.isArray(s.gifts) ? s.gifts : [];
    const allGifts = rank === "greater"
      ? GREATER_GIFTS.filter(g => g.god === alg.key || g.god === "all")
      : HERALD_GIFTS.filter(g => g.god === "all" || g.god === alg.key);
    const giftMap = new Map(allGifts.map(g => [g.key, g]));
    const ownedGiftObjs = ownedGifts.map(k => giftMap.get(k)).filter(Boolean);
    const favorSpent = ownedGiftObjs.reduce((acc, g) => acc + (g.xp || 0), 0);

    const bftbgStacks = Math.min(8, Math.max(0, Number(this.actor.getFlag?.("warhammer-dbc", "bftbgStacks")) || 0));
    const barrierOn = !this.actor.getFlag?.("warhammer-dbc", "sorcerousBarrierOff");

    context.daemon = {
      allegiance: alg.key,
      alg,
      isKhorne,
      isTzeentch,
      bftbgStacks,
      barrierOn,
      canPsyker: !isKhorne,                       // Кхорн ненавидит колдовство
      isPsykerRaw: !!s.isPsyker,
      showPsy: !!s.isPsyker && !isKhorne,
      allegianceOptions: DEMON_ALLEGIANCES.map(a => ({ key: a.key, label: a.label, selected: a.key === alg.key })),
      rank,
      rankOptions: DEMON_RANKS.map(r => ({ key: r.key, label: r.label, selected: r.key === rank })),
      rankMeta: DEMON_RANKS.find(r => r.key === rank) || null,
      form,
      formOptions: DEMON_FORMS.map(f => ({ key: f.key, label: f.label, selected: f.key === form })),
      formDur: formDuration(form),
      formMeta: DEMON_FORMS.find(f => f.key === form) || null,
      veil,
      veilSign: veil >= 0 ? `+${veil}` : String(veil),
      veilStep: vStep.step,
      veilBanished: vStep.banished,
      veilMustTest: vStep.mustTest,
      showLocus,
      locusRadius: Math.floor(wpVal / 2),
      activeLocusKey,
      activeLocus,
      lociOptions: lociList.map(l => ({ ...l, selected: l.key === activeLocusKey })),
      showFavor: favBudget > 0,
      favorBudget: favBudget,
      favorSpent,
      favorLeft: favBudget - favorSpent,
      ownedGifts: ownedGiftObjs,
      instability: s.instabilityRating ?? 1,
      trueName: s.trueName || "",
      trueNameKnown: !!s.trueNameKnown,
      portfolio: s.portfolio || "",
      weaponProps: DEMON_WEAPON_PROPS,
      keyTraits: DEMON_KEY_TRAITS,
      // Аватар вместо сигила бога, если арт заменён на пользовательский.
      customImg: !SIGIL_PATHS.has(this.actor.img),
      img: this.actor.img,
      // Кольцо Ран (длина окружности r=34 ≈ 213.6) и слоги Истинного Имени.
      woundsDash: (213.6 * Math.max(0, Math.min(1, (s.wounds?.value ?? 0) / Math.max(1, s.wounds?.max ?? 1)))).toFixed(1),
      syllables: String(s.trueName || "").split(/[\s\-·']+/).filter(Boolean)
    };
    // Селектор Бога-покровителя из Записей — только для персонажей-Хаоситов, не для демонов.
    context.showPatronPicker = false;
    return context;
  }

  activateListeners(html) {
    super.activateListeners(html);
    if (!this.isEditable) return;
    html.find(".daemon-instability-btn").click(() => this._rollInstability());
    html.find(".daemon-infamy-btn").click(() => this._rollInfamy());
    html.find(".daemon-bftbg-add").click(async () => {
      const cur = Math.min(8, Math.max(0, Number(this.actor.getFlag?.("warhammer-dbc", "bftbgStacks")) || 0));
      await this.actor.setFlag("warhammer-dbc", "bftbgStacks", Math.min(8, cur + 2));
      this.render(false);
    });
    html.find(".daemon-bftbg-reset").click(async () => {
      await this.actor.setFlag("warhammer-dbc", "bftbgStacks", 0);
      this.render(false);
    });
    html.find(".daemon-barrier-toggle").click(async () => {
      const off = !!this.actor.getFlag?.("warhammer-dbc", "sorcerousBarrierOff");
      await this.actor.setFlag("warhammer-dbc", "sorcerousBarrierOff", !off);
      this.render(false);
    });
    html.find(".daemon-gifts-btn").click(() => this._openGiftsPicker());
    html.find(".daemon-gift-del").click(async ev => {
      const key = ev.currentTarget.dataset.key;
      const cur = Array.isArray(this.actor.system.gifts) ? this.actor.system.gifts : [];
      await this.actor.update({ "system.gifts": cur.filter(k => k !== key) });
    });
    // Аватар: клик — выбрать своё изображение; ПКМ — вернуть сигил бога.
    html.find(".daemon-sigil").on("click", () => this._pickAvatar());
    html.find(".daemon-sigil").on("contextmenu", ev => { ev.preventDefault(); this._resetAvatar(); });
  }

  /** Диалог выбора Даров Герольда / Высшего Демона за очки Фавора. */
  _openGiftsPicker() {
    const s = this.actor.system;
    const rank = s.rank || "lesser";
    const alg = s.allegiance || "undivided";
    const pool = rank === "greater"
      ? GREATER_GIFTS.filter(g => g.god === alg || g.god === "all")
      : HERALD_GIFTS.filter(g => g.god === "all" || g.god === alg);
    const owned = new Set(Array.isArray(s.gifts) ? s.gifts : []);
    const rows = pool.map(g => `
      <label style="display:flex;gap:8px;align-items:flex-start;padding:5px 4px;border-bottom:1px solid rgba(255,255,255,.08);cursor:pointer;">
        <input type="checkbox" name="gift" value="${g.key}" ${owned.has(g.key) ? "checked" : ""} style="margin-top:3px;"/>
        <div><b>${esc(g.name)}</b> <span style="opacity:.75;">(${g.cost})</span><div style="font-size:.82em;opacity:.85;">${g.desc}</div></div>
      </label>`).join("");
    new Dialog({
      title: `Дары Фавора — ${this.actor.name}`,
      content: `<div style="max-height:420px;overflow-y:auto;padding-right:4px;">${rows || "<i>Нет доступных даров для текущего ранга/бога.</i>"}</div>`,
      buttons: {
        save: {
          icon: '<i class="fas fa-check"></i>', label: "Сохранить",
          callback: async html => {
            const root = html?.[0] ?? html;
            const picked = [...(root?.querySelectorAll?.('input[name="gift"]:checked') ?? [])].map(el => el.value);
            await this.actor.update({ "system.gifts": picked });
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "save"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-attack-dialog"], width: 540 }).render(true);
  }

  _pickAvatar() {
    new FilePicker({ type: "image", current: this.actor.img, callback: p => this._setAvatar(p) }).render(true);
  }
  _resetAvatar() {
    this._setAvatar(allegianceMeta(this.actor.system.allegiance || "undivided").sigil);
  }
  // Свой арт → без заливки (тинта); сигил бога → тинт цвета бога (красит силуэт).
  async _setAvatar(path) {
    const custom = !SIGIL_PATHS.has(path);
    const tint = custom ? null : allegianceMeta(this.actor.system.allegiance || "undivided").color;
    await this.actor.update({ img: path, "prototypeToken.texture.src": path, "prototypeToken.texture.tint": tint });
    for (const t of this.actor.getActiveTokens()) await t.document.update({ "texture.src": path, "texture.tint": tint });
  }

  // Тест Варп-Нестабильности (W+0 + Локус Цепей +Inf; учёт Истончения Завесы сцены).
  async _rollInstability() {
    const s = this.actor.system;
    const wp = s.characteristics?.wp?.total ?? 0;
    const inf = s.characteristics?.inf?.total ?? 0;
    const rating = s.instabilityRating ?? 1;
    const veil = sceneVeilTotal(canvas?.scene);
    const vStep = veilManifestStep(s.form || "trueForm", veil);
    const chainsBonus = (s.activeLocus === "chains") ? inf : 0;
    const thr = wp + chainsBonus;
    const roll = await new Roll("1d100").evaluate();
    const rv = roll.total;
    const { success, deg } = evalTest(rv, thr);
    const rollMode = chatMode();
    const notes = [];
    if (vStep.banished) notes.push(`⚠️ Завеса ${veil} (< 0): Истинная Форма мгновенно изгоняется в Варп!`);
    else if (vStep.mustTest) notes.push(`⚠️ Отрицательная Завеса (${veil}): тест Нестабильности обязателен при каждом действии!`);
    if (chainsBonus > 0) notes.push(`Локус Цепей: +${chainsBonus} (Inf) к порогу.`);
    if (s.trueNameKnown) notes.push(`Истинное Имя раскрыто: враги получают +30 W/F против демона!`);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result wh-daemon-card">
          <div class="roll-header">🌀 Тест Нестабильности — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">Сила Воли: <b>${wp}</b>${chainsBonus ? ` + ${chainsBonus} (Локус Цепей) = <b>${thr}</b>` : ""} · Warp Instability (${rating}) · Завеса: <b>${veil >= 0 ? "+" : ""}${veil}</b> (${vStep.step})</div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${success
            ? `<span class="roll-success">Удержался — ${deg} ст.</span>`
            : `<span class="roll-failure">Дестабилизация — ${deg} ст.: ${deg} непоглощаемого урона / изгнание в Варп (при падении ≤ 0 Ран).</span>`}</div>
          ${notes.length ? `<div class="dmg-tb-note">${notes.join("<br/>")}</div>` : ""}
        </div>`,
      rolls: [roll], sound: CONFIG.sounds.dice
    }, rollMode));
  }

  // Генерация Бесчестия по формуле ранга.
  async _rollInfamy() {
    const rank = DEMON_RANKS.find(r => r.key === (this.actor.system.rank || "lesser"));
    const f = rank?.infamy;
    if (!f) { ui.notifications.info("Для этого ранга Бесчестие не генерируется формулой."); return; }
    const roll = await new Roll(f).evaluate();
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result wh-daemon-card">
          <div class="roll-header">👑 Бесчестие демона — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">${rank.label}: ${f}</div>
          <div class="roll-dice">Результат: <b>${roll.total}</b> Inf</div>
          <div class="roll-threshold" style="font-size:0.85em;">Впишите в характеристику Inf (при желании).</div>
        </div>`,
      rolls: [roll], sound: CONFIG.sounds.dice
    }, rollMode));
  }
}

// ── Токен/арт демона = сигил бога (по умолчанию Неделимый), тинт по богу ─────
const SIGIL_PATHS = new Set(DEMON_ALLEGIANCES.map(a => allegianceMeta(a.key).sigil));

Hooks.on("preCreateActor", (actor, data) => {
  if ((data?.type || actor?.type) !== "daemon") return;
  const alg = data?.system?.allegiance || "undivided";
  const m = allegianceMeta(alg);
  // Демоны по умолчанию — Демонические псайкеры (кроме Кхорна: он ненавидит колдовство).
  const isKhorne = alg === "khorne";
  const defaultImg = globalThis.CONST?.DEFAULT_TOKEN || "icons/svg/mystery-man.svg";
  const patch = {};
  if (!data?.img || data.img === defaultImg) patch.img = m.sigil;
  const protoPatch = {};
  const protoSrc = data?.prototypeToken?.texture?.src;
  if (!protoSrc || protoSrc === defaultImg) protoPatch.texture = { src: m.sigil, tint: m.color };
  if (data?.prototypeToken?.actorLink === undefined) protoPatch.actorLink = true;
  if (Object.keys(protoPatch).length) patch.prototypeToken = protoPatch;
  const sysPatch = {};
  if (data?.system?.isPsyker === undefined) sysPatch.isPsyker = !isKhorne;
  else if (isKhorne && data.system.isPsyker) sysPatch.isPsyker = false;
  if (!data?.system?.psyker?.class) sysPatch.psyker = { class: "daemonic" };
  if (Object.keys(sysPatch).length) patch.system = sysPatch;
  if (Object.keys(patch).length) actor.updateSource(patch);
});

Hooks.on("updateActor", async (actor, changes, _options, userId) => {
  if (actor.type !== "daemon" || changes?.system?.allegiance === undefined) return;
  const activeGM = game.users.activeGM;
  if (activeGM ? activeGM !== game.user : userId !== game.user.id) return;
  try {
    const m = allegianceMeta(actor.system.allegiance);
    const upd = {};
    // Кхорн ненавидит колдовство — демон Кхорна не может быть псайкером.
    if (actor.system.allegiance === "khorne" && actor.system.isPsyker) upd["system.isPsyker"] = false;
    // Кастомный арт/токен не трогаем — синкаем только если стоит один из сигилов.
    if (SIGIL_PATHS.has(actor.img) && actor.img !== m.sigil) upd.img = m.sigil;
    const protoSrc = actor.prototypeToken?.texture?.src;
    const protoTint = actor.prototypeToken?.texture?.tint;
    if (SIGIL_PATHS.has(protoSrc)) {
      if (protoSrc !== m.sigil) upd["prototypeToken.texture.src"] = m.sigil;
      if (String(protoTint ?? "").toLowerCase() !== String(m.color ?? "").toLowerCase()) upd["prototypeToken.texture.tint"] = m.color;
    } else if (protoTint) {
      upd["prototypeToken.texture.tint"] = null;   // свой арт — без заливки
    }
    if (Object.keys(upd).length) await actor.update(upd);
    // Батчим обновления токенов по сценам с проверкой no-op.
    const byScene = new Map();
    const queueTok = (doc) => {
      const scene = doc?.parent;
      if (!doc || !scene) return;
      let map = byScene.get(scene);
      if (!map) { map = new Map(); byScene.set(scene, map); }
      if (map.has(doc.id)) return;
      const src = doc.texture?.src;
      const tint = doc.texture?.tint;
      const u = { _id: doc.id };
      let dirty = false;
      if (SIGIL_PATHS.has(src)) {
        if (src !== m.sigil) { u["texture.src"] = m.sigil; dirty = true; }
        if (String(tint ?? "").toLowerCase() !== String(m.color ?? "").toLowerCase()) { u["texture.tint"] = m.color; dirty = true; }
      } else if (tint) {
        u["texture.tint"] = null;   // свой арт — снять заливку
        dirty = true;
      }
      if (dirty) map.set(doc.id, u);
    };
    if (actor.isToken && actor.token) {
      queueTok(actor.token);
    } else {
      for (const scene of game.scenes ?? []) {
        for (const t of scene.tokens) if (t.actorId === actor.id && t.actorLink) queueTok(t);
      }
      for (const t of actor.getActiveTokens?.() ?? []) queueTok(t.document);
    }
    for (const [scene, map] of byScene) {
      const updates = [...map.values()];
      if (updates.length) await scene.updateEmbeddedDocuments("Token", updates);
    }
  } catch (err) {
    console.warn("warhammer-dbc | daemon allegiance sync:", err);
  }
});
