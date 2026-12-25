// module/sheets/ship/actions-combat.mjs — общие приказы/диалоги мостика, турели, таран, абордаж, криты и орбитальный обстрел.
import { SHIP_WEAPON_ARCS, crewRatingSkill } from "../../constants/ship.mjs";
import { getShipCrit, SHIP_MANEUVERS, SHIP_LONG_ACTIONS, RAM_DAMAGE } from "../../constants/ship-combat.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { evalTest, signedDeg } from "../../helpers/test.mjs";
import { beginTargeting } from "../../combat/aim.mjs";
import { FACE_NAMES, targetDefence, restartLimit, spendShields } from "../../combat/void-watch.mjs";
import { applyVoyage, plasmaCost, storesFor } from "../../helpers/void-stores.mjs";
import { applyShipHullDamageToActor, clearShipWeaponSlowReload } from "../../combat/void-combat.mjs";
import { persistBridgeOrderEffect } from "../../combat/void-bridge-orders.mjs";
import { showVoidPsychicDialog, consumeVoidPsychicEffect } from "../../combat/void-psychic-runtime.mjs";
import {
  isShipInWarpCombat,
  setShipWarpCombat,
  rollWarpCombatTable,
  tickShipFires,
  boardingCommandModifier,
  resolveBoardingCpCm
} from "../../combat/void-warp-combat.mjs";
import { normalizeCompartmentStatus } from "../../helpers/ship-damage.mjs";
import { voidTerror, isNightShip } from "../../nightlords/void-hunt.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { ICO, isNodeDown } from "./constants.mjs";
import { resolveOfficerStat } from "./officers-drop.mjs";

function canBoard(actor) {
  return (actor.system.crew?.population ?? 100) > 10 && (actor.system.crew?.morale ?? 100) > 20;
}

export async function applyBridgeOrder(actor, key, result, choice, target) {
  const ops = actor.system.voidStores || {};
  const o = {};
  const restart = key === "restart" || key === "holyRestart";
  if (restart) {
    if (!actor.system.voidShieldsDown || (ops.restartCount || 0) >= restartLimit(actor)) return;
    o.restartCount = (ops.restartCount || 0) + 1;
    if (!result.success && result.deg >= 3) {
      const vs = actor.items.find(i => i.type === "component" && i.system.kind === "voidShield" && !isNodeDown(i.system));
      if (vs) await vs.update({ "system.status": "unpowered" });
    }
  }
  if (key === "fastReload" && !result.success && result.deg >= 3) {
    const loss = await new Roll("1d5").evaluate();
    await actor.update({ "system.crew.population": Math.max(0, actor.system.crew.population - loss.total) });
  }
  if (key === "flankSpeed") await applyVoyage(actor, { fuel: plasmaCost(storesFor(actor), "flank") });
  if (result.success) switch (key) {
    case "flankSpeed": o.speedMod = (ops.speedMod || 0) + result.deg; break;
    case "overdrive": o.overdrive = actor.items.some(i => /Форсажные камеры/i.test(i.name) && !isNodeDown(i.system)) ? 2 : 1; break;
    case "swing": o.bsMod = String(actor.system.hull?.turnArc || "").includes("90") ? 0 : -20; break;
    case "acrossDeck":
    case "underKeel":
      if (target) Object.assign(o, { targetUuid: target.uuid, targetFace: key === "acrossDeck" ? "dorsal" : "keel", sourceArc: choice, bsMod: -10 });
      break;
    case "reinforce":
      if (!ops.reinforced) Object.assign(o, { reinforced: true, speedMod: (ops.speedMod || 0) - 1 });
      break;
    case "shiftShields": Object.assign(o, { shieldFace: choice, shieldMod: (ops.shieldMod || 0) + (ops.shieldFace ? 0 : 1) }); break;
    case "pulse":
      o.shieldMod = (ops.shieldMod || 0) - 1;
      if (target?.isOwner) {
        const spent = await spendShields(target, 1 + Math.floor(result.deg / 2), "", "side", { pulse: true });
        if (spent.cancelled) return ui.notifications.warn("Импульс отменён. Щиты цели не изменились.");
      } else ui.notifications.info("Списать щиты противника должен владелец или МИ.");
      break;
    case "chant": o.chant = true; break;
    case "arcAugury": Object.assign(o, { rangeGun: choice, rangeBoost: 2 + Math.floor(result.deg / 2) }); break;
    case "fastReload": if (choice) await clearShipWeaponSlowReload(actor, choice); break;
    case "doubleTorps": o.doubleTorpedoes = true; break;
    case "rearmOrdnance": o.torpedoLock = 0; break;
    case "silent": await actor.update({ "system.voidShieldsDown": true }); break;
    case "restart":
    case "holyRestart":
      Object.assign(o, { shieldSpent: 0, halfShields: false });
      if (key === "restart") o.speedMod = (ops.speedMod || 0) - 2;
      break;
  }
  if (Object.keys(o).length) {
    const patch = Object.fromEntries(Object.entries(o).map(([k,v]) => [`system.voidStores.${k}`, v]));
    if (restart && result.success) patch["system.voidShieldsDown"] = false;
    await actor.update(patch);
  }
  return persistBridgeOrderEffect(actor, key, result, { choice, target });
}

export const ShipActionsCombatMixin = {
  /** Эффективный CR экипажа (учитывает бонус узлов, напр. Цепное звено когитаторов +5 CR). */
  _effectiveCR(actor = this.actor) {
    return (Number(actor?.system?.derived?.crewRatingOverride) || crewRatingSkill(actor?.system?.crew?.rating))
      + (Number(actor?.system?.derived?.combat?.crBonus) || 0);
  },
  /** Степени успеха по общим правилам теста (стр. 25: 1–5 успех, 96+ провал, Предел ≤0 — провал); 0 — провал. */
  _dos(rv, thr) {
    const t = evalTest(rv, thr);
    return t.success ? t.deg : 0;
  },

  _chat(html, rolls = []) {
    return ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">${html}</div>`,
      rolls,
      sound: CONFIG.sounds.dice
    }, chatMode()));
  },

  /** Цель-корабль из game.user.targets (не сам корабль). */
  _orderTarget() {
    return [...(game.user?.targets ?? [])].find(t => {
      const a = t.actor ?? t.document?.actor;
      return a?.type === "ship" && a.id !== this.actor.id;
    }) || null;
  },

  /**
   * Окно приказа корабля (тот же вид, что окно стрельбы): карточка приказа и цели, кнопка выбора
   * цели перекрестием, сетка полей, живой порог с разбивкой, правила под спойлером.
   * cfg: { title, gi, name, sub, chips[], target:bool, tgtChips(tgtActor)->[], fields (HTML), rules, fireLabel,
   *        total(v)->{total, parts:[[label, value]], extra}, onFire(html), reopen() }
   */
  _orderDialog(cfg) {
    const tok = cfg.target ? this._orderTarget() : null;
    const tgt = tok ? (tok.actor ?? tok.document?.actor) : null;
    const chip = (c) => Array.isArray(c) ? `<span class="${c[2] || ""}">${esc(String(c[0]))} <b>${esc(String(c[1]))}</b></span>` : `<span>${esc(String(c))}</span>`;
    const tgtCard = !cfg.target ? "" : `
          <div class="sfd-arrow"><i class="wh-gi gi-crosshair"></i></div>
          <div class="sfd-card sfd-tgt ${tgt ? "" : "none"}">
            ${tgt ? `<img src="${esc(tok.document?.texture?.src || tgt.img || "")}" alt=""/>
            <div class="sfd-ttl"><b>${esc(tok.name || tgt.name)}</b><small>${esc(tgt.system.shipClass || "")}</small></div>
            <div class="sfd-chips">${(cfg.tgtChips?.(tgt) || []).map(chip).join("")}</div>`
            : `<i class="wh-gi gi-targeted"></i><div class="sfd-ttl"><b>Цель не выбрана</b><small>«Выбрать цель» — перекрестие на карте.</small></div>`}
          </div>`;
    const content = `
      <div class="wh-ship-fire sfd">
        <div class="sfd-top ${cfg.target ? "" : "solo"}">
          <div class="sfd-card sfd-gun">
            <i class="wh-gi gi-${cfg.gi || "megaphone"}"></i>
            <div class="sfd-ttl"><b>${esc(cfg.name)}</b><small>${esc(cfg.sub || this.actor.name)}</small></div>
            <div class="sfd-chips">${(cfg.chips || []).map(chip).join("")}</div>
          </div>${tgtCard}
        </div>
        <div class="sfd-grid">${cfg.fields || ""}</div>
        <div class="sfd-total"><span>${esc(cfg.totalLabel || "Порог")}</span><b id="od-total">—</b><small id="od-break"></small></div>
        ${cfg.rules ? `<details class="sfd-rules"><summary>Правила</summary>${cfg.rules}</details>` : ""}
      </div>`;
    const buttons = {};
    if (cfg.target && canvas?.ready) {
      buttons.retarget = {
        icon: '<i class="fas fa-crosshairs"></i>',
        label: tgt ? "Сменить цель" : "Выбрать цель",
        callback: () => setTimeout(() => beginTargeting(this.actor, null, () => cfg.reopen(), cfg.name), 50)
      };
    }
    buttons.fire = { icon: `<i class="fas ${cfg.fireIcon || "fa-burst"}"></i>`, label: cfg.fireLabel || "Выполнить", callback: html => cfg.onFire(html, tgt) };
    buttons.cancel = { label: "Отмена" };
    new Dialog({
      title: cfg.title, content, buttons, default: "fire",
      render: html => {
        cfg.onRender?.(html);
        const upd = () => {
          const v = (id) => parseInt(html.find(id).val()) || 0;
          const r = cfg.total?.(v, html) || { total: 0, parts: [] };
          html.find("#od-total").text(r.total);
          html.find("#od-break").html((r.parts || []).filter(([, x], i) => i === 0 || x).map(([l, x], i) => `${esc(l)} ${i === 0 ? x : x > 0 ? `+${x}` : `−${-x}`}`).join(" · ") + (r.extra ? ` · ${r.extra}` : ""));
        };
        html.find("input, select").on("input change", upd);
        upd();
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog", "wh-attack-dialog", "wh-ship-fire-dialog"], width: cfg.width || 520, resizable: true }).render(true);
  },

  /** Поле сетки окна приказа. */
  _odField(id, label, value, { wide = false, min = null, type = "number", options = null, note = "" } = {}) {
    const ctrl = options
      ? `<select id="${id}">${options.map(([v, l, sel]) => `<option value="${esc(String(v))}" ${sel ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`
      : `<input id="${id}" type="${type}" value="${esc(String(value))}"${min != null ? ` min="${min}"` : ""}/>`;
    return `<label class="${wide ? "wide" : ""}"><span>${esc(label)}${note ? ` <em>${esc(note)}</em>` : ""}</span>${ctrl}</label>`;
  },

  // ── Турели: защита от торпед / малых судов ──────────────────────────────────
  _showTurretDialog() {
    const tr = Number(this.actor.system.derived?.chars?.turretRating) || 0;
    const cr = this._effectiveCR();
    const gun = resolveOfficerStat(this.actor, /канонир|турел/i, "bs", { fallback: cr, preferRe: /мастер/i });
    this._orderDialog({
      title: "Турели — защита", gi: "checked-shield", name: "Турели", sub: "Защита от торпед и малых судов", chips: [["TR", tr]],
      fields: this._odField("tr-bs", "BS (CR / канонир)", gun.value, { note: gun.name }) + this._odField("tr-tr", "Оснащённость турелями (TR)", tr)
        + this._odField("tr-mod", "Доп. модификатор", 0, { note: "эскорт −10, хребет или киль +5" }) + this._odField("tr-in", "Входящих торпед/судов", 1, { min: 1 }),
      total: v => ({ total: v("#tr-bs") + v("#tr-tr") * 5 + v("#tr-mod"), parts: [["BS", v("#tr-bs")], ["TR×5", v("#tr-tr") * 5], ["мод.", v("#tr-mod")]] }),
      rules: "Бросок BS + 5×TR. Успех = 1 сбитие + 1 за каждые 2 доп. успеха. Каждое сбитие уничтожает 1 торпеду или 1 судно эскадрильи. Эскорт-истребители дают −10 к BS.",
      fireLabel: "Огонь турелей!", fireIcon: "fa-shield-halved", reopen: () => this._showTurretDialog(),
      onFire: async html => {
        const bs = parseInt(html.find("#tr-bs").val()) || 0, trv = parseInt(html.find("#tr-tr").val()) || 0;
        const md = parseInt(html.find("#tr-mod").val()) || 0, inc = parseInt(html.find("#tr-in").val()) || 1;
        if (trv < 1) return ui.notifications.warn("Для обороны нужен хотя бы один класс турелей.");
        const thr = bs + trv * 5 + md;
        const r = await new Roll("1d100").evaluate();
        const dos = this._dos(r.total, thr);
        const kills = dos > 0 ? Math.min(inc, 1 + Math.floor((dos - 1) / 2)) : 0;
        await this._chat(`<div class="roll-header">${ICO.shield} Турели — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">BS ${bs} + TR×5 ${trv * 5}${md ? ` ${md >= 0 ? "+" : ""}${md}` : ""} → Порог <b>${thr}</b></div>
          <div class="roll-dice">${ICO.dice} 1d100: <b>${r.total}</b> (${dos} ст.)</div>
          <div class="roll-outcome">${kills > 0 ? `<span class="roll-success">Сбито: <b>${kills}</b> из ${inc} — уменьшите залп/волну.</span>` : `<span class="roll-failure">Турели промахнулись.</span>`}</div>`, [r]);
      }
    });
  },

  // ── Таран ──────────────────────────────────────────────────────────────────
  _showRamDialog() {
    const der = this.actor.system.derived || {};
    const mn  = Number(der.chars?.manoeuvrability) || 0;
    const baseDice = RAM_DAMAGE[der.shipType || this.actor.system.shipType] || "2d10";
    const deadly = Array.isArray(der.combat?.deadlyRammingFormulas) ? der.combat.deadlyRammingFormulas : [];
    const dice = deadly.length ? [baseDice, ...deadly].join("+") : baseDice;
    const prowArm = targetDefence(this.actor, "prow").armour;
    const cr = this._effectiveCR();
    const helm = resolveOfficerStat(this.actor, /рулев|штурман|пилот|капитан/i, "ag", { fallback: cr });
    this._orderDialog({
      title: "Таран", gi: "rocket", name: "Таран", sub: `Урон ${dice} + лобовая броня ${prowArm}`,
      chips: [["MN", mn], ["Броня", prowArm], ...(deadly.length ? [["Смерт. таран", `+${deadly.join("+")}`]] : [])],
      target: true, tgtChips: t => [["Броня", Number(t.system.derived?.chars?.armour) || 0], ["Прочность", `${t.system.hullIntegrity?.value ?? 0}`]],
      fields: this._odField("rm-op", "Operate (Voidship) рулевого", helm.value, { note: helm.name }) + this._odField("rm-mn", "Манёвренность (MN)", mn) + this._odField("rm-mod", "Доп. модификатор", 0)
        + this._odField("rm-face", "Сторона цели", "", { options: ["prow","side","stern"].map(k => [k, FACE_NAMES[k], k === "side"]) }),
      total: v => ({ total: v("#rm-op") + v("#rm-mn") - 20 + v("#rm-mod"), parts: [["Operate", v("#rm-op")], ["MN", v("#rm-mn")], ["таран", -20], ["мод.", v("#rm-mod")]] }),
      rules: `Тест Operate + MN − 20. Урон цели: ${dice} + лобовая броня (щиты не спасают). Таранящий получает 1d5 + броня цели (сквозь щиты) — применяется к нему сразу, с потерями экипажа (учтён Дредноут).`,
      fireLabel: "Таранить!", fireIcon: "fa-angles-up", reopen: () => this._showRamDialog(),
      onFire: async (html, tgt) => {
        const tgtArm = targetDefence(tgt, html.find("#rm-face").val()).armour;
        await this._resolveRam(parseInt(html.find("#rm-op").val()) || 0, parseInt(html.find("#rm-mn").val()) || 0, parseInt(html.find("#rm-mod").val()) || 0, dice, prowArm, tgt, tgtArm);
      }
    });
  },

  async _resolveRam(op, mn, mod, dice, prowArm, tgt, tgtArm) {
    const threshold = op + mn - 20 + mod;
    const roll = await (new Roll("1d100")).evaluate();
    const hit  = evalTest(roll.total, threshold).success;
    const rollMode = chatMode();
    const allRolls = [roll];
    let body;
    if (!hit) {
      body = `<div class="roll-outcome"><span class="roll-failure">Промах — таран не удался.</span></div>`;
    } else {
      const dmgR = await (new Roll(dice)).evaluate(); allRolls.push(dmgR);
      const selfR = await (new Roll("1d5")).evaluate(); allRolls.push(selfR);
      const ramDmg  = Math.max(0, dmgR.total + prowArm - tgtArm);                 // цели (сквозь щиты)
      const selfDmg = Math.max(0, selfR.total + tgtArm - prowArm);                 // таранящему (сквозь щиты)
      // Урон таранящему применяем сразу к себе (с учётом Dreadnought и crewMods).
      const selfRes = await applyShipHullDamageToActor(this.actor, selfDmg);
      if (selfRes?.reason === "cancelled") return ui.notifications.warn("Таран отменён. Изменения корабля не сохранены.");
      const cur = selfRes?.cur ?? (Number(this.actor.system.hullIntegrity?.value) || 0);
      const next = selfRes?.next ?? cur;
      const cpLost = selfRes?.cpDelta ?? 0;
      const cmLost = selfRes?.cmDelta ?? 0;
      const dreadNote = selfRes?.dreadnoughtProtected ? " (Дредноут)" : "";
      const tgtAttr = tgt?.uuid ? ` data-target-uuid="${esc(tgt.uuid)}"` : "";
      body = `
        <div class="roll-outcome"><span class="roll-success">${ICO.hit} Таран удался!</span></div>
        <div class="roll-damage-section">
          <div class="roll-damage-label">${ICO.dmg} Урон цели: <b>${ramDmg}</b> (${dice} ${dmgR.total} + броня ${prowArm} − броня цели ${tgtArm}, щиты не спасают)</div>
          <button class="wh-ship-dmg-btn" type="button" data-hi="${ramDmg}"${tgtAttr}>${ICO.dmg} Применить ${ramDmg} → ${esc(tgt?.name || "отмеченной цели")}</button>
        </div>
        <div class="roll-threshold" style="font-size:0.85em;">Таранящий получил <b>${selfRes?.lost ?? 0}</b> Прочности (1d5 ${selfR.total} + броня цели ${tgtArm} − нос ${prowArm}): ${cur} → ${next}${(cpLost || cmLost) ? `, экипаж −${cpLost} CP / −${cmLost} CM` : ""}${dreadNote}.</div>`;
    }
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">Таран — ${esc(this.actor.name)}${tgt ? ` → ${esc(tgt.name)}` : ""}</div>
        <div class="roll-threshold">Operate+MN−20: <b>${op}</b> +${mn} −20${mod ? ` ${mod >= 0 ? "+" : ""}${mod}` : ""} → Порог <b>${threshold}</b></div>
        <div class="roll-dice">${ICO.dice} 1d100: <b>${roll.total}</b></div>
        ${body}</div>`,
      rolls: allRolls, sound: CONFIG.sounds.dice
    }, rollMode));
  },

  // ── Абордаж ────────────────────────────────────────────────────────────────
  _showBoardingDialog() {
    if (isShipInWarpCombat(this.actor)) return ui.notifications.warn("В варп-бою абордаж невозможен.");
    if (!canBoard(this.actor)) return ui.notifications.warn("При CP ≤ 10 или CM ≤ 20 абордаж недоступен.");
    const my = this.actor.system, myDer = this.actor.system.derived || {};
    const tTok = this._orderTarget(); const tgtA = tTok ? (tTok.actor ?? tTok.document?.actor) : null;
    const tDer = tgtA?.system.derived || {};
    const g = (o, p, d = 0) => Number(foundry.utils.getProperty(o, p)) || d;
    const nl = isNightShip(this.actor) && voidTerror(this.actor) ? voidTerror(this.actor) : 0;
    const cr = this._effectiveCR();
    const cap = resolveOfficerStat(this.actor, /капитан|старпом|оружи|абордаж|комиссар/i, "fel", { fallback: cr, preferRe: /капитан/i });
    const myCommand = boardingCommandModifier(this.actor, false);
    const tgCommand = boardingCommandModifier(tgtA, true);
    const tgCr = tgtA ? this._effectiveCR(tgtA) : 40;
    const bonus = (v) => {
      const cpDiff = Math.floor(Math.abs(v("#bd-mcp") - v("#bd-tcp")) / 10) * 10, hiDiff = Math.floor(Math.abs(v("#bd-mhi") - v("#bd-thi")) / 10) * 10;
      return {
        my: (v("#bd-mcp") >= v("#bd-tcp") ? cpDiff : 0) + (v("#bd-mhi") >= v("#bd-thi") ? hiDiff : 0) + v("#bd-mtr") * 10 + myCommand,
        tg: (v("#bd-tcp") > v("#bd-mcp") ? cpDiff : 0) + (v("#bd-thi") > v("#bd-mhi") ? hiDiff : 0) + v("#bd-ttr") * 10 + tgCommand
      };
    };
    this._orderDialog({
      title: "Абордаж — встречный Command", gi: "two-shadows", name: "Абордаж", sub: "Встречный тест Command", chips: [["CP", g(my, "crew.population")], ["Прочн.", g(my, "hullIntegrity.value")], ["TR", g(myDer, "chars.turretRating")]],
      target: true, tgtChips: t => [["CP", g(t.system, "crew.population")], ["Прочн.", g(t.system, "hullIntegrity.value")], ["TR", g(t.system.derived || {}, "chars.turretRating")]],
      fields: this._odField("bd-mc", "Наш Command", cap.value, { note: cap.name }) + this._odField("bd-tc", "Command цели", tgCr)
        + this._odField("bd-mcp", "Наш CP", g(my, "crew.population")) + this._odField("bd-tcp", "CP цели", tgtA ? g(tgtA.system, "crew.population") : 0)
        + this._odField("bd-mhi", "Наша прочность", g(my, "hullIntegrity.value")) + this._odField("bd-thi", "Прочность цели", tgtA ? g(tgtA.system, "hullIntegrity.value") : 0)
        + this._odField("bd-mtr", "Наш TR", g(myDer, "chars.turretRating")) + this._odField("bd-ttr", "TR цели", tgtA ? g(tDer, "chars.turretRating") : 0)
        + (nl ? `<label class="wide sfd-check"><input id="bd-nl" type="checkbox" checked/><span>Ведёт Повелитель Ночи — Ужас пустоты ${nl}: +${nl * 5} к Command, жертва теряет ещё 1 CM за Успех</span></label>` : ""),
      totalLabel: "Наш порог",
      total: (v, html) => {
        const b = bonus(v); const nlB = html.find("#bd-nl").is(":checked") ? nl * 5 : 0;
        return { total: v("#bd-mc") + b.my + nlB, parts: [["Command", v("#bd-mc")], ["преимущества/узлы", b.my], ["Ужас", nlB]], extra: `цель ${v("#bd-tc") + b.tg}` };
      },
      rules: "Сначала сцепка: Operate(Voidship)+MN−20. Затем встречный Command. Модификаторы: +10×TR; +10 за каждые 10 разницы CP; +10 за каждые 10 разницы Прочности — большему; штрафы морали/CP и бонусы защиты узлов учитываются автоматически. За каждый чистый успех: −1d5 CP и −1d5 CM ИЛИ −1 Прочности проигравшему.",
      fireLabel: "Абордаж!", fireIcon: "fa-people-arrows", reopen: () => this._showBoardingDialog(),
      onFire: async (html, tgt) => {
        const v = id => parseInt(html.find(id).val()) || 0;
        await this._resolveBoarding({
          mc: v("#bd-mc"), tc: v("#bd-tc"), mcp: v("#bd-mcp"), tcp: v("#bd-tcp"),
          mhi: v("#bd-mhi"), thi: v("#bd-thi"), mtr: v("#bd-mtr"), ttr: v("#bd-ttr"), tgt,
          myExtra: myCommand, tgExtra: tgCommand,
          nlTerror: html.find("#bd-nl").is(":checked") ? voidTerror(this.actor) : 0
        });
      }
    });
  },

  async _resolveBoarding(o) {
    // Бонусы: TR (обеим сторонам как их турели), разница CP/HI даёт +10/10 большему + штрафы морали и защита узлов.
    const cpDiff = Math.floor(Math.abs(o.mcp - o.tcp) / 10) * 10;
    const hiDiff = Math.floor(Math.abs(o.mhi - o.thi) / 10) * 10;
    // Liber Noctis: абордаж под началом Повелителя Ночи — +5 за пункт Ужаса пустоты.
    const nlBonus = (o.nlTerror || 0) * 5;
    const myMod = (o.mcp >= o.tcp ? cpDiff : 0) + (o.mhi >= o.thi ? hiDiff : 0) + o.mtr * 10 + (Number(o.myExtra) || 0) + nlBonus;
    const tgMod = (o.tcp >  o.mcp ? cpDiff : 0) + (o.thi >  o.mhi ? hiDiff : 0) + o.ttr * 10 + (Number(o.tgExtra) || 0);
    const myThr = o.mc + myMod, tgThr = o.tc + tgMod;
    const r1 = await (new Roll("1d100")).evaluate(), r2 = await (new Roll("1d100")).evaluate();
    // Встречный тест: разница степеней со знаком (стр. 25 — 1–5/96+ учитываются).
    const myDeg = signedDeg(r1.total, myThr);
    const tgDeg = signedDeg(r2.total, tgThr);
    const net = myDeg - tgDeg;
    const winner = net > 0 ? this.actor.name : net < 0 ? (o.tgt?.name || "цель") : "ничья";
    const netAbs = Math.abs(net);
    const rollMode = chatMode();
    const loserIsTarget = net > 0;
    const tgtAttr = o.tgt?.uuid ? ` data-target-uuid="${esc(o.tgt.uuid)}"` : "";
    const applyBtn = (net !== 0 && o.tgt) ? `
        <div class="roll-damage-section">
          <div class="roll-damage-label">За каждый успех (${netAbs}): −1d5 CP и −1d5 CM ИЛИ −1 Прочности проигравшему.</div>
          ${loserIsTarget ? `<button class="wh-ship-dmg-btn" type="button" data-hi="${netAbs}"${tgtAttr}>${ICO.dmg} Применить ${netAbs} Прочности → ${esc(o.tgt.name)}</button>` : `<div class="roll-threshold" style="font-size:0.82em;">Проиграл ваш корабль — примените урон/потери к себе вручную.</div>`}
        </div>` : "";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${ICO.hit} Абордаж — встречный Command</div>
        <div class="roll-threshold">Мы: <b>${o.mc}</b>${myMod ? `${myMod > 0 ? "+" : ""}${myMod}` : ""}→${myThr}, бросок <b>${r1.total}</b> (${myDeg} ст.)</div>
        <div class="roll-threshold">Цель: <b>${o.tc}</b>${tgMod ? `${tgMod > 0 ? "+" : ""}${tgMod}` : ""}→${tgThr}, бросок <b>${r2.total}</b> (${tgDeg} ст.)</div>
        <div class="roll-outcome">${net === 0 ? `<span class="roll-failure">Ничья — абордаж продолжается в следующем СХ.</span>` : `<span class="roll-success">Победил: <b>${esc(winner)}</b> — чистых успехов ${netAbs}.</span>`}</div>
        ${applyBtn}
        ${nlBonus ? `<div class="roll-threshold">Ведёт Повелитель Ночи: +${nlBonus} от Ужаса пустоты.${net > 0 ? ` Жертва теряет ещё <b>${netAbs} CM</b> сверх обычного.` : ""}</div>` : ""}
        <div class="roll-threshold" style="font-size:0.8em;">Проигравший делает бросок CM: ≤ — держится (снова тест), провал — сдаётся.</div>
      </div>`,
      rolls: [r1, r2], sound: CONFIG.sounds.dice
    }, rollMode));
  },

  // ── Критическое попадание по кораблю ───────────────────────────────────────
  async _rollShipCrit() {
    const crippled = !!this.actor.system.derived?.crippled;
    const content = `<div style="padding:6px;">
      <div class="atk-dlg-row"><label>Режим броска:</label>
        <select id="sc-mode">
          <option value="d5" ${crippled ? "" : "selected"}>Обычный крит (1d5)</option>
          <option value="idx" ${crippled ? "selected" : ""}>По урону полуразрушенного (1–11)</option>
        </select>
      </div>
      <div class="atk-dlg-row"><label>Индекс (если 1–11):</label><input id="sc-idx" type="number" min="1" max="11" value="6"/></div>
    </div>`;
    new Dialog({
      title: `Критический эффект — ${this.actor.name}`,
      content,
      buttons: {
        ok: {
          label: "Определить крит", icon: '<i class="fas fa-burst"></i>',
          callback: async html => {
            const mode = html.find("#sc-mode").val();
            let val, rolls = [];
            if (mode === "idx") {
              val = Math.max(1, Math.min(11, parseInt(html.find("#sc-idx").val()) || 1));
            } else {
              const r = await (new Roll("1d5")).evaluate();
              val = r.total; rolls = [r];
            }
            const ce = getShipCrit(val);
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor: this.actor }),
              content: `<div class="wh-roll-result"><div class="roll-header">Критическое попадание (корабль)</div>
                <div class="roll-dice">${mode === "idx" ? `Индекс пробития: <b>${val}</b>` : `1d5 = <b>${val}</b>`}</div>
                <div class="roll-outcome"><span class="roll-success">${esc(ce?.name || "")}</span></div>
                <div class="roll-distort-desc">${esc(ce?.text || "")}</div></div>`,
              rolls, sound: CONFIG.sounds.dice
            }, chatMode()));
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "ok"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], resizable: true }).render(true);
  },

  /** Исполняемый бросок Манёвра или Длительного Действия мостика с автоподстановкой офицера. */
  _showBridgeActionDialog(act, kind) {
    const inWarp = isShipInWarpCombat(this.actor);
    if (inWarp && ["hitAndRun", "launchFighters", "launchPatrol", "launchBombers", "launchAssault", "launchTorpedoBombers"].includes(act.key))
      return ui.notifications.warn("В варп-бою малые суда и абордаж недоступны (Книга Пустоты, с. 148).");

    // Специальные действия запуска МЛА переводим прямо в их боевые диалоги.
    if (act.key === "launchFighters") return this._showFighterDialog();
    if (act.key === "launchBombers")  return this._showCraftAttack("bomber");
    if (act.key === "launchAssault")  return this._showCraftAttack("assault");

    const der = this.actor.system.derived || {};
    if (der.combat?.isDreadnought && kind === "maneuver" && (act.key === "newHeading" || act.key === "evasive")) {
      return ui.notifications.warn(`Корпус со свойством «Дредноут» не может выполнять манёвр «${act.name}».`);
    }

    // Действия без теста (например «По умолчанию» / «Запуск патруля») — сразу в чат.
    if (!act.test || act.test.trim() === "—") {
      return persistBridgeOrderEffect(this.actor, act.key, { success: true, deg: 1 }).then(() =>
        this._chat(`<div class="roll-header">${esc(act.name)} — ${esc(this.actor.name)}</div>
        <div class="roll-threshold">${kind === "maneuver" ? "Манёвр" : "Длительное действие"} без броска</div>
        <div class="roll-distort-desc">${esc(act.desc)}</div>`)
      );
    }

    const ops = this.actor.system.voidStores || {};
    const st = this.actor.system.shipType;
    if (act.key === "strafe" && !["transport","raider","frigate","lightCruiser"].includes(st))
      return ui.notifications.warn("Такой корпус не может выполнять боковой сдвиг.");
    if (act.key === "hitAndRun" && !canBoard(this.actor)) return ui.notifications.warn("Экипаж не может выполнить высадку.");
    const cp = this.actor.system.crew?.population ?? 100;
    const supportPenalty = ["emergencyRep", "firefighting", "repelBoarders"].includes(act.key) ? (cp <= 10 ? -20 : cp <= 60 ? -5 : 0) : 0;
    const difficulty = (act.mod || 0) + supportPenalty
      - (act.key === "swing" && ["grandCruiser","battleship"].includes(st) ? 10 : 0)
      - (act.key === "rearmOrdnance" && ops.torpedoLock ? 10 : 0);
    const gun = ["arcAugury", "fastReload", "lockOn"].includes(act.key);
    const dive = ["acrossDeck","underKeel"].includes(act.key);
    const needsTarget = dive || act.key === "pulse" || act.key === "vulnerability" || act.key === "jamComms";
    if ((dive || act.key === "pulse") && !this._orderTarget()) return ui.notifications.warn("Отметьте целью корабль.");
    if (["restart","holyRestart"].includes(act.key) &&
        (!this.actor.system.voidShieldsDown || (ops.restartCount || 0) >= restartLimit(this.actor)))
      return ui.notifications.warn("Для перезапуска нужны схлопнувшиеся щиты и оставшиеся попытки.");
    const comps = [...this.actor.items].filter(i => i.type === "component");
    const crewTalents = der.crewTalents || {};
    const choices = gun ? comps.filter(i => i.system.kind === "weapon").map(i => [i.id, i.name])
      : dive ? Object.entries(SHIP_WEAPON_ARCS)
      : act.key === "shiftShields" ? [["prow","Нос"],["side","Борта"],["stern","Корма"]]
      : act.key === "aidSpirit" ? [["mn", "Манёвренность (MN)"], ["dt", "Обнаружение (DT)"]]
      : act.key === "warpGuidance" ? [["fire", "Игнор влияния варпа: Стрельба"], ["maneuver", "Игнор влияния варпа: Манёвр"], ...(crewTalents.flags?.vectorizationMaster ? [["both", "Оба (Мастер наведения, −10)"]] : [])]
      : act.key === "putBacks" ? [["weapon", "Стрельба узла"], ["repair", "Срочный ремонт"], ["firefighting", "Тушение пожара"]]
      : act.key === "emergencyRep" ? comps.filter(i => i.system.kind !== "hull" && ["damaged", "unpowered", "depressurized"].includes(normalizeCompartmentStatus(i.system))).map(i => [i.id, i.name])
      : act.key === "firefighting" ? comps.filter(i => normalizeCompartmentStatus(i.system) === "fire").map(i => [i.id, i.name])
      : [];
    const choiceLabel = gun ? "Орудие" : act.key === "aidSpirit" ? "Характеристика" : act.key === "warpGuidance" ? "Варп-защита" : act.key === "emergencyRep" ? "Повреждённый узел" : act.key === "firefighting" ? "Горящий отсек" : "Позиция / цель";
    const chars = der.chars || {};
    const cr = this._effectiveCR();
    const penCmd = Number(der.penalties?.command) || 0;
    const postRe = act.post ? new RegExp(act.post, "i") : null;
    const statKey = /tech|scrutiny|nav|deceive/i.test(act.test) ? ["int", "per"]
      : /operate/i.test(act.test) ? "int"
      : /command|charm|intimidate/i.test(act.test) ? "fel"
      : "wp";
    const off = resolveOfficerStat(this.actor, postRe, statKey, { fallback: cr });
    const base = off.value;
    const who = off.actor ? `${off.name} (${off.title})` : `Экипаж (CR ${cr})`;
    const isSpeedTest = (kind === "maneuver" && (act.key === "speed" || act.key === "courseSpeed"))
      || (kind === "action" && act.key === "flankSpeed");
    const penSpeedTest = isSpeedTest ? (Number(der.penalties?.speedTest) || 0) : 0;
    const repairBridgeBonus = (kind === "action" && act.key === "emergencyRep") ? (Number(der.combat?.repairTechBonus) || 0) : 0;
    const augurRangeBonus = (kind === "action" && (act.key === "activeAugury" || act.key === "focusedAugury"))
      ? (Number(der.combat?.effectiveDistance?.augur) || 0) : 0;
    const talentOrderBonus = Number(crewTalents.orderMods?.[act.key]) || 0;
    const tiesBonus = kind === "action" ? (Number(der.voidPsychic?.longActionBonus) || 0) : 0;
    const putBacksScope = String(der.bridgeEffects?.putBacksScope || "");
    const putBacksBonus = (kind === "action" && (
      (act.key === "emergencyRep" && putBacksScope === "repair")
      || (act.key === "firefighting" && putBacksScope === "firefighting")
    )) ? (Number(der.bridgeEffects?.putBacksBonus) || 0) : 0;
    const shipMod = (act.shipStat === "mn" ? (Number(chars.manoeuvrability) || 0)
      : act.shipStat === "dt" ? (Number(chars.detection) || 0)
      : act.shipStat === "cmd" ? penCmd
      : act.shipStat === "cr" ? Math.floor(cr / 10) * 5
      : 0) + penSpeedTest + repairBridgeBonus + talentOrderBonus + tiesBonus + putBacksBonus;
    const extraChips = [];
    if (augurRangeBonus) extraChips.push(["Дальн. авгуров", `+${augurRangeBonus} ПЕ`]);
    if (repairBridgeBonus) extraChips.push(["Боевой мостик", `+${repairBridgeBonus}`]);
    if (talentOrderBonus) extraChips.push(["Таланты экипажа", `+${talentOrderBonus}`]);
    if (putBacksBonus) extraChips.push(["Навались!", `+${putBacksBonus}`]);
    if (tiesBonus) extraChips.push(["Связующие узы", `+${tiesBonus}`]);
    if (kind === "maneuver" && der.voidPsychic?.maneuverBonusDos) extraChips.push(["Прорицание пути", `+${der.voidPsychic.maneuverBonusDos} СУ`]);
    this._orderDialog({
      title: `${kind === "maneuver" ? "Манёвр" : "Действие"}: ${act.name}`,
      gi: kind === "maneuver" ? "compass" : "sliders",
      name: act.name, sub: `${who} · ${act.test}`,
      target: needsTarget,
      chips: [[act.shipStat ? act.shipStat.toUpperCase() : "Мод", shipMod + difficulty], ...extraChips],
      fields: this._odField("ba-base", `База (${who})`, base)
        + this._odField("ba-ship", "Бонус корабля (MN/DT/CR/таланты)", shipMod)
        + this._odField("ba-mod", "Сложность / прочее", difficulty)
        + (choices.length ? this._odField("ba-choice", choiceLabel, "", { options: choices }) : ""),
      totalLabel: "Порог теста",
      total: v => ({ total: v("#ba-base") + v("#ba-ship") + v("#ba-mod"),
        parts: [["база", v("#ba-base")], ["корабль", v("#ba-ship")], ["мод", v("#ba-mod")]] }),
      rules: act.desc,
      fireLabel: "Выполнить!", fireIcon: "fa-dice-d20",
      reopen: () => this._showBridgeActionDialog(act, kind),
      onFire: async html => {
        const v = id => parseInt(html.find(id).val()) || 0;
        const option = html.find("#ba-choice").val();
        const extraChoicePen = (act.key === "warpGuidance" && option === "both") ? -10 : 0;
        const thr = v("#ba-base") + v("#ba-ship") + v("#ba-mod") + extraChoicePen;
        const r = await new Roll("1d100").evaluate();
        const res = evalTest(r.total, thr);
        if (kind === "action" && tiesBonus > 0) {
          await consumeVoidPsychicEffect(this.actor, "theTiesThatBind");
        }
        let diviningNote = "";
        if (kind === "maneuver" && res.success) {
          const div = await consumeVoidPsychicEffect(this.actor, "diviningTheWay");
          if (div?.data?.maneuverBonusDos) {
            res.deg += Number(div.data.maneuverBonusDos) || 0;
            diviningNote = ` (+${div.data.maneuverBonusDos} СУ от Прорицания пути)`;
          }
        }
        if (kind === "maneuver") await this.actor.update({"system.voidStores.difficultManeuver": v("#ba-ship")+v("#ba-mod")<0});
        const persisted = await applyBridgeOrder(this.actor, act.key, res, option, this._orderTarget()?.actor);
        const persistLabel = persisted?.effect?.data?.label ? `<div class="roll-damage-meta">⚓ ${esc(persisted.effect.data.label)}</div>` : "";
        await this._chat(`<div class="roll-header">${esc(act.name)} — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">${esc(who)} · ${esc(act.test)} → порог <b>${thr}</b> · 1d100: <b>${r.total}</b></div>
          <div class="roll-outcome">${res.success
            ? `<span class="roll-success">Успех (${res.deg} СУ)${esc(diviningNote)}</span>`
            : `<span class="roll-failure">Провал (${res.deg} СП)</span>`}</div>
          ${persistLabel}
          <div class="roll-distort-desc">${esc(act.desc)}</div>`, [r]);
      }
    });
  },

  /** Корабельная психотехника (18/18 техник Книги Пустоты). */
  _openVoidPsychicDialog() {
    const tgtTok = this._orderTarget();
    const tgt = tgtTok ? (tgtTok.actor ?? tgtTok.document?.actor) : null;
    showVoidPsychicDialog(this.actor, { targetShip: tgt });
  },

  /** Переключить режим Варп-боя (−10 DT, таблицы Поворота/Хода/Огня, без МЛА и абордажа). */
  async _toggleWarpCombat() {
    const next = !isShipInWarpCombat(this.actor);
    await setShipWarpCombat(this.actor, next);
    ui.notifications.info(next ? `«${this.actor.name}»: режим Варп-боя ВКЛЮЧЁН (−10 DT, таблицы варпа).` : `«${this.actor.name}»: выход из Варп-боя.`);
  },

  /** Бросок по таблице Варп-боя (turn / move / fire). */
  async _rollWarpCombat(kind) {
    await rollWarpCombatTable(this.actor, kind, { postChat: true });
  },

  /** Немедленный тик и распространение пожаров на борту. */
  async _tickShipFiresNow() {
    const res = await tickShipFires(this.actor, { postChat: true });
    if (!res.burningCount) ui.notifications.info("На корабле нет активных пожаров.");
  },

  /** Диалог альтернативного Абордажа через потери CP и CM. */
  _openBoardingCpCmDialog() {
    if (isShipInWarpCombat(this.actor)) return ui.notifications.warn("В варп-бою абордаж невозможен.");
    if (!canBoard(this.actor)) return ui.notifications.warn("При CP ≤ 10 или CM ≤ 20 абордаж недоступен.");
    const tTok = this._orderTarget();
    const tgt = tTok ? (tTok.actor ?? tTok.document?.actor) : null;
    if (!tgt) return ui.notifications.warn("Отметьте целью корабль для абордажа (CP/CM).");
    const cr = this._effectiveCR();
    const cap = resolveOfficerStat(this.actor, /капитан|старпом|оружи|абордаж|комиссар/i, "fel", { fallback: cr, preferRe: /капитан/i });
    const tgCr = this._effectiveCR(tgt);
    this._orderDialog({
      title: "Абордаж (CP / CM)", gi: "two-shadows", name: "Абордаж через CP/CM", sub: `${this.actor.name} → ${tgt.name}`,
      chips: [["CP", this.actor.system.crew?.population ?? 0], ["CM", this.actor.system.crew?.morale ?? 0]],
      target: true,
      tgtChips: t => [["CP", t.system.crew?.population ?? 0], ["CM", t.system.crew?.morale ?? 0]],
      fields: this._odField("bcp-atk", "Наш Command", cap.value, { note: cap.name })
        + this._odField("bcp-def", "Command цели", tgCr)
        + this._odField("bcp-amod", "Наш доп. мод.", 0)
        + this._odField("bcp-dmod", "Доп. мод. цели", 0),
      totalLabel: "База атакующего",
      total: v => ({ total: v("#bcp-atk") + v("#bcp-amod"), parts: [["Command", v("#bcp-atk")], ["мод.", v("#bcp-amod")]] }),
      rules: "Автоматически учитывает разницу CP/HI, TR×10, таланты экипажа (Boarder, По воле капитана), «Отражение абордажа», Тенебро-лабиринты и списание потерь CP/CM.",
      fireLabel: "Решить абордаж (CP/CM)", fireIcon: "fa-skull-crossbones",
      reopen: () => this._openBoardingCpCmDialog(),
      onFire: async (html, targetActor) => {
        const v = id => parseInt(html.find(id).val()) || 0;
        await resolveBoardingCpCm(this.actor, targetActor || tgt, {
          attackerSkill: v("#bcp-atk"), defenderSkill: v("#bcp-def"),
          attackerMod: v("#bcp-amod"), defenderMod: v("#bcp-dmod"),
          applyDamage: true, postChat: true
        });
      }
    });
  },

  /** Орбитальный обстрел планеты (Книга Битв, стр. 15, 19). */
  _showOrbitalBombardDialog() {
    const der = this.actor.system.derived || {};
    const cr = this._effectiveCR();
    const helm = resolveOfficerStat(this.actor, /рулев|штурман|пилот|капитан/i, "ag", { fallback: cr });
    const gun  = resolveOfficerStat(this.actor, /канонир/i, "bs", { fallback: cr, preferRe: /мастер/i });
    const penBS = Number(der.penalties?.bs) || 0;
    const orbBonus = Number(der.combat?.orbitalStrikeBonus) || 0;
    const hasDeathFromSky = [...(this.actor.items || [])].some(i =>
      i.type === "component" && i.system?.kind === "weapon" && !isNodeDown(i.system)
      && (i.system.shipProps || []).some(p => p.key === "deathFromSky")
    );
    const chips = [["CR", cr]];
    if (orbBonus) chips.push(["Орбит. удар", `+${orbBonus}`]);
    if (hasDeathFromSky) chips.push(["Смерть с небес", "бомбардировочн."]);
    this._orderDialog({
      title: `Орбитальный обстрел — ${this.actor.name}`,
      gi: "meteor", name: "Орбитальный обстрел планеты", sub: "Книга Битв, стр. 15, 19",
      chips,
      fields: this._odField("ob-type", "Тип батареи", "macro", {
          wide: true,
          options: [
            ["macro", "Макробатарея (40+5d10 Числ. / 4d10+5, Pen 4)", true],
            ["lance", "Лэнс-батарея (75+5d10 Числ. / 5d10+10 Э, Pen 6)", false]
          ]
        })
        + this._odField("ob-op", "Operate (Voidships) −40", helm.value - 40, { note: helm.name })
        + this._odField("ob-bs", `BS канонира −40${orbBonus ? ` +${orbBonus} орб.` : ""}`, gun.value - 40 + penBS + orbBonus, { note: gun.name }),
      totalLabel: "Порог BS",
      total: v => ({ total: v("#ob-bs"), parts: [["BS", v("#ob-bs")]] }),
      rules: `Два теста (−40): выход на орбиту (Operate) и наведение (BS${orbBonus ? `, учтён бонус Орбитального удара +${orbBonus}` : ""}). При провале снос 2d10 + СП км.${hasDeathFromSky ? " Бомбардировочное орудие («Смерть с небес») усиливает орбитальную бомбардировку." : ""} Пережившие обстрел формирования без теста Command −40 обращаются в бегство.`,
      fireLabel: "Огонь с орбиты!", fireIcon: "fa-meteor",
      reopen: () => this._showOrbitalBombardDialog(),
      onFire: async html => {
        const type = html.find("#ob-type").val();
        const opThr = parseInt(html.find("#ob-op").val()) || 0;
        const bsThr = parseInt(html.find("#ob-bs").val()) || 0;
        const rOp = await new Roll("1d100").evaluate(), rBs = await new Roll("1d100").evaluate();
        const tOp = evalTest(rOp.total, opThr), tBs = evalTest(rBs.total, bsThr);
        const rolls = [rOp, rBs];
        const fails = (tOp.success ? 0 : tOp.deg) + (tBs.success ? 0 : tBs.deg);
        let scatterHtml = "";
        if (fails > 0) {
          const rSc = await new Roll(`2d10+${fails}`).evaluate();
          rolls.push(rSc);
          scatterHtml = `<div class="roll-failure">Снос точки удара: <b>${rSc.total} км</b> (2d10 + ${fails} СП)</div>`;
        }
        const armyRoll = await new Roll(type === "lance" ? "75+5d10" : "40+5d10").evaluate();
        const soloRoll = await new Roll(type === "lance" ? "5d10+10" : "4d10+5").evaluate();
        rolls.push(armyRoll, soloRoll);
        await this._chat(`<div class="roll-header">☄️ Орбитальный обстрел — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">Выход (Operate): ${rOp.total}/${opThr} (${tOp.success ? `Успех ${tOp.deg}` : `Провал ${tOp.deg}`}) · Огонь (BS): ${rBs.total}/${bsThr} (${tBs.success ? `Успех ${tBs.deg}` : `Провал ${tBs.deg}`})</div>
          ${scatterHtml || `<div class="roll-outcome"><span class="roll-success">Прямое накрытие квадрата!</span></div>`}
          <div class="roll-damage-section">
            <div>По Формированию (Книга Битв): <b>−${armyRoll.total} Численности</b> (пережившие — Command −40 или бегство)</div>
            <div>По одиночным целям: <b>${soloRoll.total}</b> ${type === "lance" ? "E, Pen 6" : "X, Pen 4"}</div>
          </div>`, rolls);
      }
    });
  }
};

/** Просмотровые слушатели боевых вкладок (доступны и наблюдателям): переход к дугам орудий. */
export function bindCombatPublicListeners(sheet, html) {
  // Схема корабля: клик по дуге — к её орудиям на вкладке «Бой».
  html.find("[data-arc-go]").on("click", ev => {
    const key = ev.currentTarget.dataset.arcGo;
    const sec = sheet.element?.querySelector?.(`.shx-arcsec[data-arc="${key}"]`);
    if (!sec) {
      ui.notifications.info(`${SHIP_WEAPON_ARCS[key] || key}: у корпуса нет слотов и орудий на этой позиции.`);
      return;
    }
    sheet.activateLegacyTab?.("combat");
    setTimeout(() => {
      sec.scrollIntoView({ block: "start", behavior: "smooth" });
      sec.classList.remove("flash"); void sec.offsetWidth; sec.classList.add("flash");
    }, 60);
  });
}

/** Редактируемые слушатели действий мостика, щитов/прочности, инициативы и боевых приказов. */
export function bindCombatActionsListeners(sheet, html) {

  // Исполняемые Манёвры и Длительные Действия мостика (Книга Пустоты v.2, стр. 131–137).
  html.find(".ship-bridge-roll").on("click", ev => {
    const kind = ev.currentTarget.dataset.kind;
    const key  = ev.currentTarget.dataset.key;
    const src  = kind === "maneuver" ? SHIP_MANEUVERS : SHIP_LONG_ACTIONS;
    const act  = src.find(x => x.key === key);
    if (act) sheet._showBridgeActionDialog(act, kind);
  });

  // Орбитальный обстрел планеты (Книга Битв, стр. 15, 19).
  html.find(".ship-orbital-bombard").on("click", () => sheet._showOrbitalBombardDialog());

  // Пустотные щиты: клик по лампочкам — схлопнуть / восстановить.
  html.find("[data-shx-shields]").on("click", () => {
    if (sheet.isEditable) sheet.actor.update({ "system.voidShieldsDown": !sheet.actor.system.voidShieldsDown, "system.voidStores.shieldSpent": 0, "system.voidStores.halfShields": false });
  });

  // Прочность: колесо мыши по шкале — ±1.
  html.find("[data-shx-hi]").each((_, el) => el.addEventListener("wheel", ev => {
    if (!sheet.isEditable) return;
    ev.preventDefault();
    const max = Number(sheet.actor.system.derived?.hullIntegrityMax) || 0;
    const now = Number(sheet.actor.system.hullIntegrity?.value) || 0;
    const next = Math.max(0, Math.min(max, now + (ev.deltaY < 0 ? 1 : -1)));
    if (next !== now) sheet.actor.update({ "system.hullIntegrity.value": next });
  }, { passive: false }));

  // Инициатива: 1d10 + бонус DT корабля (при активном бое — через трекер).
  html.find(".ship-init-roll").click(async () => {
    if (game.combat && typeof sheet.actor.rollInitiative === "function") {
      await sheet.actor.rollInitiative({ createCombatants: true });
      return;
    }
    const dt = Number(sheet.actor.system.derived?.dt ?? sheet.actor.system.derived?.chars?.detection) || 0;
    const dtBonus = Math.floor(Math.max(0, dt) / 10);
    const r  = await (new Roll(`1d10 + ${dtBonus}`)).evaluate();
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">Инициатива корабля</div>
        <div class="roll-dice">1d10 + DT.b ${dtBonus} (DT ${dt}) = <b>${r.total}</b></div></div>`,
      rolls: [r], sound: CONFIG.sounds.dice
    }, rollMode));
  });

  html.find(".ship-crit-roll").click(() => sheet._rollShipCrit());
  html.find(".ship-ram-roll").click(() => sheet._showRamDialog());
  html.find(".ship-board-roll").click(() => sheet._showBoardingDialog());
  html.find(".ship-board-cpcm-roll").click(() => sheet._openBoardingCpCmDialog());
  html.find(".ship-turret-roll").click(() => sheet._showTurretDialog());
  html.find(".ship-void-psychic").click(() => sheet._openVoidPsychicDialog());
  html.find(".ship-warp-combat-toggle").click(() => sheet._toggleWarpCombat());
  html.find(".ship-warp-roll").on("click", ev => {
    const kind = ev.currentTarget.dataset.warpKind;
    if (kind) sheet._rollWarpCombat(kind);
  });
  html.find(".ship-fire-tick").click(() => sheet._tickShipFiresNow());
}
