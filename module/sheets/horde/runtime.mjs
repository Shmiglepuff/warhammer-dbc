import { evalTest } from "../../helpers/test.mjs";
// module/sheets/horde-sheet.mjs
// Лист Орды — множество слабых врагов, действующих как один персонаж.
// Магнитуда вместо Ран, Размер по Магнитуде, психологический урон, состояние.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { WEAPON_CLASSES, DAMAGE_TYPES } from "../../constants/items.mjs";
import { HIT_LOCATIONS } from "../../constants/combat.mjs";
import { resolveCharFormula, _degWord } from "../../helpers/utils.mjs";
import { extraHordeHits, resolveWeaponPropsList, aggregateAuto, applyDamageDiceMods,
         buildPropertyChatBlock, buildTargetEffectButtons } from "../../combat/weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries } from "../../combat/weapon-mods.mjs";
import { qualityEffects } from "../../constants/quality.mjs";
import { computeTargetAttackModifiers } from "../../combat/target-modifiers.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { resolveHudWeaponIcon } from "../../helpers/hud-icons.mjs";
// v13+/v14: FilePicker живёт в foundry.applications.apps (берём реализацию лениво — её могут подменить модули).
const FilePicker = class { constructor(o) { return new foundry.applications.apps.FilePicker.implementation(o); } };

const CHAR_ORDER = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];
// Общие модификаторы атаки Орды (без Прицеливания и Избирательных — их у Орд нет).
const HORDE_COMMON_MODS = [
  { label: "Слабый свет",   melee: -10, ranged: -10 },
  { label: "Дым / туман",   melee: -10, ranged: -20 },
  { label: "Тьма",          melee: -20, ranged: -30 },
  { label: "Цель лежит",    melee:  20, ranged: -20 },
  { label: "Цель бежит",    melee:  20, ranged: -20 },
  { label: "Цель Оглушена", melee:  20, ranged:  20 },
  { label: "Цель Врасплох", melee:  30, ranged:  30 }
];
const HORDE_RANGED_MODS = [
  { label: "Дистанция в упор (+30)",   value:  30 },
  { label: "Короткая дистанция (+10)", value:  10 },
  { label: "Боевая дистанция (±0)",    value:   0 },
  { label: "Дальняя дистанция (−10)",  value: -10 },
  { label: "Экстрем. дистанция (−30)", value: -30 }
];

export class HordeRuntimeMethods {

  async _buildHordeContext(context) {
    const system = this.actor.system;
    context.system = system;

    context.chars = CHAR_ORDER.map(k => ({
      key: k, abbr: CHARACTERISTICS[k]?.abbr || k.toUpperCase(),
      label: CHARACTERISTICS[k]?.label || k,
      total: system.characteristics?.[k]?.total ?? 0,
      bonus: system.characteristics?.[k]?.bonus ?? 0,
      base:  system.characteristics?.[k]?.base ?? 0,
      advance: system.characteristics?.[k]?.advance ?? 0
    }));

    context.d = system.derived || {};
    context.weapons = this.actor.items.filter(i => i.type === "weapon")
      .map(i => ({ id: i.id, name: i.name, img: resolveHudWeaponIcon(i), sys: i.system, cls: WEAPON_CLASSES[i.system?.weaponClass] || "" }));
    context.talents = this.actor.items.filter(i => i.type === "talent" || i.type === "trait")
      .map(i => ({ id: i.id, name: i.name, img: i.img, type: i.type,
        summary: i.system?.benefit || i.system?.summary || i.system?.description || "" }));

    // Кольцо Магнитуды: длина дуги (r=100 → окружность ≈ 628) и засечки порогов 50% / 25%.
    const pct = Math.max(0, Math.min(100, Number(context.d.pct) || 0));
    context.ring = {
      dash: (628.3 * pct / 100).toFixed(1),
      ticks: [{ deg: 180, cls: "half" }, { deg: 90, cls: "quarter" }]
    };

    context.stateLabel = { steady: "Боеспособна", weakened: "Ослаблена потерями", broken: "Сломлена — рассыпается" }[context.d.state] || "";
    context.hordeImg = (this.actor.img && !/mystery-man\.svg|actor-icons\/horde\.svg/i.test(this.actor.img))
      ? this.actor.img
      : "systems/warhammer-dbc/assets/rogue-trader/icons/rt-horde-swarm.webp";
    context.isGM = game.user.isGM;
    return context;
  }

  _activateHordeListeners(html) {
    const el = html[0] ?? html;
    if (!this.isEditable) return;

    // Портрет отряда: выбор изображения через файл-пикер.
    el.querySelector(".horde-portrait")?.addEventListener("click", () => {
      const FP = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
      const fp = new FP({
        type: "image",
        current: this.actor.img || "",
        callback: path => this.actor.update({ img: path })
      });
      if (typeof fp.browse === "function") fp.browse();
      else fp.render({ force: true });
    });

    // Бросок характеристики (d100 vs total).
    el.querySelectorAll("[data-char-roll]").forEach(b =>
      b.addEventListener("click", () => this._rollChar(b.dataset.charRoll)));

    // Управление Магнитудой (Shift/Ctrl — шаг ×5).
    const stp = (ev) => (ev.shiftKey || ev.ctrlKey) ? 5 : 1;
    el.querySelector("[data-mag='dmg']")?.addEventListener("click", (ev) => this._magChange(-stp(ev), 0));
    el.querySelector("[data-mag='heal']")?.addEventListener("click", (ev) => this._magChange(stp(ev), 0));
    el.querySelector("[data-mag='psych']")?.addEventListener("click", (ev) => this._magChange(-stp(ev), stp(ev)));
    el.querySelector("[data-mag='psychheal']")?.addEventListener("click", (ev) => this._magChange(stp(ev), -stp(ev)));
    el.querySelector("[data-mag='reset']")?.addEventListener("click", () => this._magReset());

    // Предметы: создать / открыть / удалить.
    el.querySelectorAll("[data-item-create]").forEach(b =>
      b.addEventListener("click", () => this._createItem(b.dataset.itemCreate)));
    el.querySelectorAll("[data-item-edit]").forEach(b =>
      b.addEventListener("click", () => this.actor.items.get(b.dataset.itemEdit)?.sheet.render(true)));
    el.querySelectorAll("[data-item-delete]").forEach(b =>
      b.addEventListener("click", () => this._deleteItem(b.dataset.itemDelete)));
    el.querySelectorAll("[data-weapon-roll]").forEach(b =>
      b.addEventListener("click", () => this._hordeAttackDialog(b.dataset.weaponRoll)));
  }

  async _magChange(dMag, dPsych) {
    const s = this.actor.system;
    const start = Number(s.magnitude?.start) || 0;
    const cur   = Number(s.magnitude?.value) || 0;
    const psych = Number(s.psychDamage) || 0;
    let effMag   = dMag;
    let effPsych = dPsych;
    // Психологический урон не может превысить остаток Магнитуды (иначе лечение психоурона регенерирует Магнитуду сверх потерь).
    if (dPsych > 0 && dMag < 0) {
      effPsych = Math.min(dPsych, cur);
    }
    // Снятие психологического урона восстанавливает Магнитуду только в пределах имеющегося psychDamage.
    if (dPsych < 0) {
      const healed = Math.min(psych, -dPsych);
      if (healed <= 0) return;
      effPsych = -healed;
      effMag   = dMag > 0 ? Math.min(dMag, healed) : dMag;
    }
    const newVal   = Math.max(0, cur + effMag);
    const cap = start > 0 ? start : Infinity;
    const clamped  = Math.min(newVal, cap);
    const newPsych = Math.max(0, psych + effPsych);
    await this.actor.update({ "system.magnitude.value": clamped, "system.psychDamage": newPsych });
  }

  async _magReset() {
    const start = Number(this.actor.system.magnitude?.start) || 0;
    await this.actor.update({ "system.magnitude.value": start, "system.psychDamage": 0 });
  }

  async _createItem(type) {
    const label = type === "weapon" ? "Оружие" : "Черта";
    const [it] = await this.actor.createEmbeddedDocuments("Item", [{ name: `Новое: ${label}`, type }]);
    it?.sheet.render(true);
  }

  async _deleteItem(id) {
    const it = this.actor.items.get(id); if (!it) return;
    const ok = await Dialog.confirm({ title: "Удалить", content: `<p>Удалить «${esc(it.name)}»?</p>` });
    if (ok) await it.delete();
  }

  async _rollChar(key) {
    const meta = CHARACTERISTICS[key];
    const st   = this.actor.system.derived?.state;
    // Потерявшая более 50% Магнитуды Орда: −10 к тестам W (стр. 54).
    const weak = key === "wp" && (st === "weakened" || st === "broken") ? -10 : 0;
    const val  = (this.actor.system.characteristics?.[key]?.total ?? 0) + weak;
    const roll = await new Roll("1d100").evaluate();
    const rv = roll.total;
    const { success, deg } = evalTest(rv, val);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${esc(this.actor.name)} — ${esc(meta?.label || key)}</div>
        <div class="roll-threshold">${esc(meta?.abbr || key)}: Порог <b>${val}</b>${weak ? ` (−10: Орда ослаблена потерями)` : ""}</div>
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">${success
          ? `<span class="roll-success">Успех (${deg} ст.)</span>`
          : `<span class="roll-failure">Провал (${deg} ст.)</span>`}</div>
      </div>`,
      rolls: [roll],
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  // ── Диалог атаки Орды (по образцу атаки персонажа, с поправкой на правила Орд) ──
  _hordeAttackDialog(id) {
    const w = this.actor.items.get(id); if (!w) return;
    const sys = w.system || {};
    const isMelee = ["melee", "unarmed"].includes(sys.weaponClass);
    const key = isMelee ? "ws" : "bs";
    const meta = CHARACTERISTICS[key];
    const charVal = this.actor.system.characteristics?.[key]?.total ?? 0;
    const d = this.actor.system.derived || {};
    const targets = isMelee ? d.meleeTargets : d.rangedShots;
    if (!isMelee && !(targets > 0)) return ui.notifications?.warn("У Орды нет доступных выстрелов.");

    // Свойства оружия — напоминание.
    const modFx  = getModEffects(this.actor, w);
    const wProps = resolveWeaponPropsList(mergeWeaponPropEntries(w, modFx));
    const wp     = aggregateAuto(wProps);
    const wpBadges = wProps.map(p => {
      const r = p.def.rating ? ` (${p.rating ?? 0})` : "";
      return `<span class="atk-wprop-badge" data-tooltip="${esc(p.def.desc || "")}">${esc(p.def.label)}${esc(r)}</span>`;
    }).join("");

    // Авто-модификаторы текущей цели (Размер, Nimble, поля, состояния).
    const tgtActor = [...(game.user?.targets ?? [])][0]?.actor ?? null;
    const tgtMods = computeTargetAttackModifiers(tgtActor, { isMelee, wp });
    const tgtCond = tgtActor?.system?.conditions || {};
    const targetAutoMods = [
      ...(tgtMods.sizeMod ? [{ label: `Размер цели ${tgtMods.effTgtSize > 0 ? "+" : ""}${tgtMods.effTgtSize}`, value: tgtMods.sizeMod, auto: true }] : []),
      ...(tgtMods.nimbleMod ? [{ label: `Цель Проворна (Nimble ${tgtMods.nimble.value})`, value: tgtMods.nimbleMod, auto: true }] : []),
      ...(tgtMods.holoMod ? [{ label: "Голо-Поле Эльдар цели", value: tgtMods.holoMod, auto: true }] : []),
      ...(tgtMods.cloneMod ? [{ label: `Клонирующее Поле цели`, value: tgtMods.cloneMod, auto: true }] : []),
      ...(tgtMods.stanceMod ? [{ label: `Стойка цели (${tgtMods.stanceLabel})`, value: tgtMods.stanceMod, auto: true }] : [])
    ];
    const targetModsHtml = targetAutoMods.map(m =>
      `<label class="attack-mod-check atk-mod-auto"><input type="checkbox" class="h-mod" data-value="${m.value}" checked/><span>${esc(m.label)} (${m.value >= 0 ? "+" : ""}${m.value})</span></label>`
    ).join("");

    const rangedModsHtml = !isMelee ? HORDE_RANGED_MODS.map((m, i) =>
      `<label class="attack-mod-check"><input type="radio" name="h-range" class="h-mod" data-value="${m.value}" ${i === 2 ? "checked" : ""}/><span>${esc(m.label)}</span></label>`).join("") : "";
    const commonModsHtml = HORDE_COMMON_MODS.map(m => {
      const v = isMelee ? m.melee : m.ranged;
      const autoOn = (m.label === "Цель лежит" && tgtCond.prone) || (m.label === "Цель Оглушена" && tgtCond.stunned);
      return `<label class="attack-mod-check${autoOn ? " atk-mod-auto" : ""}"><input type="checkbox" class="h-mod" data-value="${v}" ${autoOn ? "checked" : ""}/><span>${esc(m.label)} (${v >= 0 ? "+" : ""}${v})</span></label>`;
    }).join("");

    const rangeInfo = (!isMelee && sys.range > 0)
      ? `<div class="atk-range-info"><div class="atk-range-title">Дистанции (Rng = ${esc(sys.range)}м)</div>
          <div class="atk-range-grid"><span class="atr-zone atr-pb">В упор →+30</span><span class="atr-zone atr-sh">Кор. →+10</span><span class="atr-zone atr-cb">Боевая →±0</span><span class="atr-zone atr-lg">Дальняя →−10</span><span class="atr-zone atr-ex">Экстр. →−30</span></div></div>` : "";

    const content = `<div class="wh-attack-form wh-horde-attack">
      <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(w.name)}</span><span class="atk-weapon-class">${esc(WEAPON_CLASSES[sys.weaponClass] || "")}</span></div>
      <div class="atk-horde-info">Орда · целей: <b>${esc(targets)}</b> · Магнитуда даёт <b>${esc(d.magDamageStr)}</b> к урону при попадании. Прицеливания и Избирательных атак у Орд нет.</div>
      ${wpBadges ? `<div class="atk-dlg-modifiers"><div class="atk-mods-title">Свойства оружия</div><div class="atk-wprops-list">${wpBadges}</div></div>` : ""}
      ${rangeInfo}
      <div class="atk-dlg-row"><label>Характеристика:</label><span class="atk-horde-char">${esc(meta?.abbr || key)} (${charVal})</span></div>
      <div class="atk-dlg-row"><label>Базовый порог:</label><input id="h-threshold" type="number" value="${charVal}"/></div>
      <div class="atk-dlg-row"><label>Доп. модификатор:</label><input id="h-modifier" type="number" value="0"/></div>
      ${!isMelee ? `<div class="atk-dlg-modifiers"><div class="atk-mods-title">Дистанция</div><div class="atk-mods-list">${rangedModsHtml}</div></div>` : ""}
      ${targetModsHtml ? `<div class="atk-dlg-modifiers"><div class="atk-mods-title">Цель (${esc(tgtActor.name)})</div><div class="atk-mods-list">${targetModsHtml}</div></div>` : ""}
      <div class="atk-dlg-modifiers"><div class="atk-mods-title">Модификаторы</div><div class="atk-mods-list">${commonModsHtml}</div></div>
      <div class="atk-dlg-row atk-total-row"><label>Итоговый порог:</label><span id="h-total">${charVal}</span></div>
    </div>`;

    const dlg = new Dialog({
      title: `Атака Орды: ${w.name}`,
      content,
      buttons: {
        roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Бросок!", callback: async html => {
          const base = parseInt(html.find("#h-threshold").val()) || 0;
          const mod  = parseInt(html.find("#h-modifier").val()) || 0;
          let sum = 0;
          html.find(".h-mod:checked").each((_, cb) => { sum += parseInt(cb.dataset.value) || 0; });
          await this._executeHordeAttack(w, key, base + mod + sum, isMelee, targets);
        }},
        cancel: { label: "Отмена" }
      },
      default: "roll",
      render: html => {
        const upd = () => {
          const base = parseInt(html.find("#h-threshold").val()) || 0;
          const mod  = parseInt(html.find("#h-modifier").val()) || 0;
          let sum = 0; html.find(".h-mod:checked").each((_, cb) => { sum += parseInt(cb.dataset.value) || 0; });
          html.find("#h-total").text(base + mod + sum);
        };
        html.find("#h-threshold, #h-modifier").on("input", upd);
        html.find(".h-mod").on("change", upd); upd();
      }
    }, { classes: ["warhammer-dbc", "wh-holo", "wh-attack-dialog"], width: 380 });
    dlg.render(true);
  }

  // ── Исполнение атаки Орды: попадание, урон (+кубы Магнитуды), карточка с защитой ──
  async _executeHordeAttack(w, key, threshold, isMelee, targets) {
    const sys = w.system;
    const actor = this.actor;
    const d = actor.system.derived || {};
    if (!isMelee) {
      // После открытия окна Магнитуда или число противников могли измениться.
      if (!(d.rangedShots > 0)) return ui.notifications?.warn("У Орды нет доступных выстрелов.");
      targets = d.rangedShots;
    }
    const chars = actor.system.characteristics;

    const modFx  = getModEffects(actor, w);
    const qAuto  = qualityEffects(w).auto;
    const wProps = resolveWeaponPropsList(mergeWeaponPropEntries(w, modFx));
    const wp     = aggregateAuto(wProps);
    if (!isMelee) wp.reliabilityScore += qAuto.reliabilityMod || 0;
    if (qAuto.losesPrimitive) wp.primitive = false;
    const effThreshold = threshold + (isMelee ? (qAuto.testMod || 0) : 0);

    const roll = await new Roll("1d100").evaluate();
    const rv = roll.total;
    // Орда игнорирует Критические Провалы (стр. 54): 96–100 — обычный результат по Порогу.
    const ht  = evalTest(rv, effThreshold, { critFailAt: 101 });
    const hit = ht.success;                            // «промах» у Орды — тоже урон, но без кубов Магнитуды и его можно Избегать
    const deg = ht.deg;

    // Место попадания (по перевёрнутым цифрам, как в обычной атаке; 100 → «00» → 100).
    const locRoll = rv === 100
      ? 100
      : Math.min(Math.max(parseInt(String(rv).padStart(2, "0").split("").reverse().join(""), 10) || 100, 1), 100);
    const hitLoc = (HIT_LOCATIONS.find(l => locRoll >= l.min && locRoll <= l.max)?.label) || "Торс";

    // Урон: база + S.b (рукопашная) + моды + качество + кубы Магнитуды (только при попадании).
    let pen = Math.max(0, (sys.penetration || 0) + (modFx.penMod || 0) + (qAuto.penMod || 0));
    if (wp.razorSharp && hit && deg >= 3) pen *= 2;
    const sb  = chars.s?.bonus ?? 0;
    let sbEff = sb; if (wp.mightySB) sbEff = sb * 2; if (wp.containedSB) sbEff = 0;
    const flat = (isMelee ? sbEff : 0) + (modFx.damageMod || 0) + (qAuto.damageMod || 0);
    const rawDmg = String(sys.damage || "").replace(/\s+[REIXCРЕИ](?:\([^)]*\))?\s*$/i, "").trim();
    const baseDmg = rawDmg || (isMelee ? "0" : "1d10");
    let formula = flat !== 0 ? `${baseDmg} + ${flat}` : baseDmg;
    formula = resolveCharFormula(formula, chars, actor.system.corruptionBonus ?? 0);
    if (wp.tearing) formula = applyDamageDiceMods(formula, { tearing: true, tearingExtra: wp.tearingExtra });
    const magDice = hit ? (d.magDamageDice || 0) : 0;
    let fullFormula = magDice ? `${formula} + ${magDice}d10` : formula;
    if (wp.provenRating > 0) fullFormula = applyDamageDiceMods(fullFormula, { provenRating: wp.provenRating });

    let dmgRoll;
    try {
      dmgRoll = await new Roll(fullFormula).evaluate();
    } catch (err) {
      ui.notifications.warn(`Некорректная формула урона «${fullFormula}»: ${err.message}`);
      console.error("warhammer-dbc | horde attack damage roll:", err);
      return;
    }
    const dtLabel = DAMAGE_TYPES[sys.damageType] || sys.damageType || "";
    const dtype = sys.damageType || "impact";
    const dsub = sys.damageSubtype || "";

    // Дистанции дайсов урона для наглядности.
    const diceParts = (dmgRoll.dice || []).map(die => `${die.number}d${die.faces} [${die.results.map(r => r.result).join(",")}]`).join(" + ");

    // Кнопки: применить урон всегда (попадание или «промах»); Уклонение — только при промахе
    // (обычное попадание Орды Избегать нельзя — это шквал/навал).
    const targetDocs = [...(game.user?.targets ?? [])].map(t => t.document).filter(Boolean);
    const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";
    const wPropKeys = wProps.map(p => p.key).filter(Boolean).join(",");
    const blastProp = wProps.find(p => p.key === "blast");
    const blastVal = blastProp ? (Number.isFinite(Number(blastProp.rating)) ? Number(blastProp.rating) : 1) : 0;
    const applyBtn = `<button class="wh-apply-dmg-btn" type="button" data-attacker-token="${esc(attackerTokenUuid)}"
      data-damage="${dmgRoll.total}" data-penetration="${pen}" data-damage-type="${esc(dtype)}" data-subtype="${esc(dsub)}"
      data-hit-location="${esc(hitLoc)}" data-weapon-name="${esc(w.name)}" data-attacker="${esc(actor.name)}"
      data-felling="${wp.fellingRating || 0}" data-primitive="${wp.primitive ? 1 : 0}"
      data-melta="${wp.meltaShort ? 1 : 0}" data-lance="${wp.lance ? 1 : 0}"
      data-power-field="${wp.powerField ? 1 : 0}" data-sanctified="${wp.sanctified ? 1 : 0}"
      data-force="${wp.forcePR ? 1 : 0}" data-ignore-shield="${wp.ignoreShield ? 1 : 0}"
      data-horde-hits="${extraHordeHits(wProps, wp, sys)}" data-blast="${blastVal > 0 ? 1 : 0}" data-blast-rating="${blastVal}" data-weapon-props="${esc(wPropKeys)}"
      data-tainted="${wp.taintedCorB ? 1 : 0}" data-change-rating="${wp.changeRating || 0}"
      data-bane-rating="${wp.baneRating || 0}" data-distortion="${wp.distortionRating || 0}"
      data-ignore-hand-shield="${wp.ignoreHandShield ? 1 : 0}" data-warp-soak="${wp.warpSoak ? 1 : 0}">
      Применить урон: <b>${dmgRoll.total}</b> → ${esc(hitLoc)}</button>`;
    const hordeSize = Number(d.magSize) || 1;
    const dodgeBtn = !hit
      ? `<div class="roll-defense-section"><div class="roll-section-head">Защита цели <span class="roll-head-hint">— промах Орды можно Избегать</span></div>
           <div class="roll-defense-btns"><button class="wh-dodge-btn" type="button" data-extra-mod="0" data-hits="1">Уклонение</button>
           ${isMelee && !wp.flexible ? `<button class="wh-parry-btn" type="button" data-extra-mod="0" data-hits="1" data-attacker-size="${hordeSize}" data-power-field="${wp.powerField ? 1 : 0}">Парирование</button>` : ""}</div></div>`
      : `<div class="roll-defense-note">Попадание Орды нельзя Избегать (шквал / навал).</div>`;

    const targetEffectBtns = buildTargetEffectButtons(wProps, { hit, netDamageKnown: false });
    const magNote = magDice ? ` · <span class="horde-chip">Магнитуда +${magDice}d10</span>` : "";
    const meta = CHARACTERISTICS[key];

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result horde-atk">
        ${buildPropertyChatBlock(wProps)}
        <div class="roll-header">${esc(actor.name)} — ${esc(w.name)}</div>
        <div class="roll-threshold">${esc(meta?.abbr || key)}: Порог <b>${effThreshold}</b> · целей: <b>${esc(targets)}</b> · бросок <b>${rv}</b></div>
        <div class="roll-outcome">${hit
          ? `<span class="roll-success">Попадание — ${deg} ${_degWord(deg)}, шквал накрывает цель</span>`
          : `<span class="roll-failure">Промах = попадание без бонусов Магнитуды (можно Избегать)</span>`}</div>
        ${targetDocs.length ? `<div class="roll-target-line"><i class="fa-solid fa-crosshairs"></i> Цель: ${targetDocs.map(t => `<b>${esc(t.name)}</b>`).join(", ")}</div>` : ""}
        <div class="roll-damage-section">
          <div class="roll-damage-meta">${esc(dtLabel)} · Пробитие ${pen}${isMelee ? `, S.b +${sbEff}` : ""}${magNote}</div>
          <div class="roll-damage-line"><b>${esc(hitLoc)}</b>: <b class="roll-dmg-big">${dmgRoll.total}</b> <span class="horde-dmg-formula">= ${esc(fullFormula)}${diceParts ? ` → ${esc(diceParts)}` : ""}</span></div>
        </div>
        ${targetEffectBtns}
        <div class="roll-apply-dmg-section"><div class="roll-section-head">Применить к цели <span class="roll-head-hint">— ${targetDocs.length ? "цель запомнена" : "выберите токен"}</span></div>${applyBtn}</div>
        ${dodgeBtn}
      </div>`,
      rolls: [roll, dmgRoll],
      sound: CONFIG.sounds.dice,
      flags: {
        "warhammer-dbc": {
          targets: targetDocs.map(t => t.uuid),
          attack: {
            actorId: actor.id,
            actorUuid: actor.uuid || "",
            tokenUuid: attackerTokenUuid,
            itemId: w.id || "",
            charKey: key,
            threshold: effThreshold,
            rofMode: isMelee ? "melee" : "horde"
          }
        }
      }
    }, chatMode()));
  }
}


const _mixed = new WeakSet();
export function attachHordeMixins(SheetClass) {
  if (!SheetClass?.prototype || _mixed.has(SheetClass.prototype)) return;
  _mixed.add(SheetClass.prototype);
  const descs = Object.getOwnPropertyDescriptors(HordeRuntimeMethods.prototype);
  delete descs.constructor;
  for (const [k, d] of Object.entries(descs)) {
    if (Object.prototype.hasOwnProperty.call(SheetClass.prototype, k)) continue;
    Object.defineProperty(SheetClass.prototype, k, d);
  }
}
export function buildHordeContext(sheet, context) {
  attachHordeMixins(sheet.constructor);
  return sheet._buildHordeContext(context);
}
export function activateHordeListeners(sheet, html) {
  attachHordeMixins(sheet.constructor);
  return sheet._activateHordeListeners(html);
}
