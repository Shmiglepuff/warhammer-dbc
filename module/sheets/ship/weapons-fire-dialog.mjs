// module/sheets/ship/weapons-fire-dialog.mjs — диалоги стрельбы и залпа, геометрия дуг и модификаторы прицеливания.
import { effectiveWeapon } from "../../constants/ship-quality.mjs";
import { crewRatingSkill } from "../../constants/ship.mjs";
import { torpedoProfile } from "../../constants/ship-combat.mjs";
import { beginTargeting } from "../../combat/aim.mjs";
import {
  resolveShipWeaponProperties,
  computeRelativeBearing,
  evaluateShipWeaponArc
} from "../../combat/void-combat.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { WTYPE_LABELS, isNodeDown } from "./constants.mjs";
import { resolveOfficerStat } from "./officers-drop.mjs";

import { VOID_NOVA_SHELLS } from "../../constants/void-warheads.mjs";
import { magazineFor } from "../../helpers/void-stores.mjs";
import { FACE_NAMES, targetDefence } from "../../combat/void-watch.mjs";
import { summarizeBridgeEffectModifiers } from "../../combat/void-bridge-orders.mjs";
import { getActiveVoidPsychicEffects } from "../../combat/void-psychic-runtime.mjs";
import { isShipInWarpCombat } from "../../combat/void-warp-combat.mjs";

export function targetUuidMatches(effTargetUuid, expectedUuid) {
  const a = String(effTargetUuid || "").trim();
  return !a || a === String(expectedUuid || "").trim();
}

export function readTargetFirePenalty(attackerActor, tgt) {
  if (!tgt) return 0;
  const tgtBridge = tgt.system?.derived?.bridgeEffects || summarizeBridgeEffectModifiers(tgt);
  const tgtPsy = tgt.system?.derived?.voidPsychic || {};
  const maskEff = tgtPsy.active?.maskOfTheVoid || getActiveVoidPsychicEffects(tgt).active?.maskOfTheVoid || null;
  const maskTargetUuid = maskEff?.data?.targetUuid || "";
  const rawMaskPen = Number(maskEff?.data?.enemyBsPenalty ?? tgtPsy.maskPenalty) || 0;
  const maskPenalty = targetUuidMatches(maskTargetUuid, attackerActor?.uuid) ? rawMaskPen : 0;
  return (Number(tgtBridge?.enemyHitMod) || 0) + (Number(tgtPsy.incomingHitPenalty) || 0) + maskPenalty;
}

export function readMyBridgeForTarget(attackerActor, tgt, weaponIds = null) {
  const live = summarizeBridgeEffectModifiers(attackerActor);
  const derB = attackerActor?.system?.derived?.bridgeEffects || {};
  const b = live.activeList?.length ? live : { ...live, ...derB };
  const lockTargetUuid = b.lockOnTargetUuid || b.list?.find?.(e => e.key === "lockOn")?.data?.targetUuid || "";
  const weaponMatch = !b.lockOnWeaponId || !weaponIds
    || (Array.isArray(weaponIds) ? weaponIds.includes(b.lockOnWeaponId) : b.lockOnWeaponId === weaponIds);
  const lockApplies = (Number(b.aimerBonus) || 0) > 0 && weaponMatch && targetUuidMatches(lockTargetUuid, tgt?.uuid);
  const vulnTargetUuid = b.vulnerabilityTargetUuid || b.list?.find?.(e => e.key === "vulnerability")?.data?.targetUuid || "";
  const vulnApplies = Boolean(b.vulnerabilityActive && targetUuidMatches(vulnTargetUuid, tgt?.uuid));
  return {
    bridge: b,
    lockApplies,
    lockAimer: lockApplies ? (Number(b.aimerBonus) || 0) : 0,
    putBacksAimer: (Number(b.putBacksBonus) > 0 && b.putBacksScope === "weapon") ? Number(b.putBacksBonus) : 0,
    vulnApplies
  };
}

export function faceAgainst(ship, token) {
  const pos = ship.getActiveTokens?.()[0]?.center;
  const target = token?.actor || token?.document?.actor;
  const ops = ship.system.voidStores;
  if (ops?.targetFace && ops.targetUuid === target?.uuid) return ops.targetFace;
  const side = computeRelativeBearing(token?.center, token?.document?.rotation, pos).sector;
  return side === "prow" ? "prow" : side === "aft" ? "stern" : "side";
}

export function faceControl(id, target, face) {
  const options = Object.entries(FACE_NAMES).map(([k, label]) => {
    const d = targetDefence(target, k);
    return `<option value="${k}" ${k === face ? "selected" : ""}>${label}${target ? ` · ARM ${d.armour} · VS ${d.blocks}` : ""}${d.crit ? " · крит +1" : ""}</option>`;
  });
  return `<label class="wide"><span>Сторона попадания</span><select id="${id}-face">${options.join("")}</select></label>`;
}

export function bindFace(html, id, target, extraTempVS = 0) {
  if (!target) return;
  html.find(`#${id}-face`).on("change", ev => {
    const d = targetDefence(target, ev.target.value);
    const vsVal = d.tempVS > 0 ? d.blocks : (d.blocks + Math.max(0, Number(extraTempVS) || 0));
    html.find(`#${id}-vs`).val(vsVal);
    html.find(`#${id}-arm`).val(d.armour);
  });
}

export function vsButton(tgtAttr, count, face) {
  if (!count) return "";
  const receipt = globalThis.foundry?.utils?.randomID?.() || "";
  return `<div class="roll-threshold"><button class="wh-ship-vs-btn" type="button"${tgtAttr} data-vs-count="${count}" data-vs-receipt="${receipt}" data-vs-face="${esc(face || "side")}">Учесть попадания в щиты · ${count}</button></div>`;
}

export async function gunStrength(w, rolls, halved) {
  let s = Math.max(1, Number(w.strength) || 1);
  if (/^\d{1,2}d\d{1,2}(?:\+\d{1,2})?$/i.test(w.strengthFormula)) {
    const outcomes = [];
    for (let i = 0; i < (w.strengthRollTwice ? 2 : 1); i++) {
      const r = await new Roll(w.strengthFormula).evaluate();
      rolls.push(r);
      outcomes.push(r.total);
    }
    s = Math.max(...outcomes);
  }
  return halved ? Math.ceil(s / 2) : s;
}

export const ShipWeaponsFireDialogMixin = {
  // Диалог стрельбы (в стиле атаки персонажа).
  _showFireDialog(item) {
    if (isNodeDown(item.system)) {
      return ui.notifications.warn(`Орудие «${item.name}» выведено из строя (повреждено, обесточено или уничтожено).`);
    }
    // Профиль с учётом качества узла: Good/Best.Q правят Урон, Силу, Крит и Дальность.
    const w   = effectiveWeapon(item.system);
    const der = this.actor.system.derived || {};
    const props = resolveShipWeaponProperties(item, this.actor);
    const effRange = Math.max(0, (Number(w.range) || 0) + props.rangeBonus);
    const ownAimer = (w.shipProps || item.system.shipProps || []).filter(p => p.key === "aimer").reduce((a, p) => a + (Number(p.rating) || 0), 0);
    const single = Number(der.combat?.singleTargetAimer) || 0;
    const crewT = der.crewTalents || {};
    const myPsy = der.voidPsychic || {};
    const wtKey = w.wType || "macrobattery";
    const isNova = wtKey === "nova";
    const takingShotBs = Number(myPsy.nextShotBsBonus) || 0;
    const mag = magazineFor(item, this.actor);
    const ops = this.actor.system.voidStores || {};
    const maxS = Math.max(1, Math.ceil((Number(w.strength) || 1) / (der.penalties?.strengthHalved ? 2 : 1)));
    const wtLabel = WTYPE_LABELS[wtKey] || wtKey;
    const slowLeft = Number(der.combat?.slowReloadMap?.[item.id]) || 0;

    if (wtKey === "bay") {
      return ui.notifications.info("Ангары запускают эскадрильи через Длительные Действия (см. справочник «Бой»), а не действие Стрельба.");
    }

    // BS канонира: из офицера-канонира (Мастер-канонир / любой «канонир»), если занят; иначе CR + бонус узлов.
    const crewGunFallback = (Number(this.actor.system.derived?.crewRatingOverride) || crewRatingSkill(this.actor.system.crew?.rating, 35))
      + (Number(der.combat?.crBonus) || 0);
    const { value: gunBS, name: gunName } = resolveOfficerStat(
      this.actor, /канонир/i, "bs", { fallback: crewGunFallback, preferRe: /мастер/i }
    );

    const isTorpedo = wtKey === "torpedo";
    const torps = this.actor.items.filter(i => i.type === "torpedo" && (Number(i.system.quantity) || 0) > 0);
    if (isTorpedo && !torps.length) {
      return ui.notifications.warn("Нет торпед в боезапасе. Создайте торпеду («+ торпеда» на вкладке «Бой») и задайте количество.");
    }
    const warheadRow = isTorpedo ? `
        <label class="wide"><span>Торпеда (боезапас)</span>
          <select id="sf-torp">
            ${torps.map(t => { const p = torpedoProfile(t.system.warhead, t.system.navSystem); return `<option value="${t.id}">${esc(t.name)} — ${p?.label || ""} ×${t.system.quantity}</option>`; }).join("")}
          </select></label>
        <label><span>Пуск, шт. (≤ S ${maxS * (ops.doubleTorpedoes ? 2 : 1)})</span><input id="sf-count" type="number" value="1" min="1"/></label>
        <label><span>Залп</span><select id="sf-area"><option value="0">Обычный</option><option value="-20">Площадной · −20</option></select></label>`
      : isNova ? `<label class="wide"><span>Боеголовка</span><select id="sf-nova">${VOID_NOVA_SHELLS.map(t => `<option value="${t.id}">${esc(t.label)} · ${t.dmg || "особое"}</option>`).join("")}</select></label>`
      : mag && !w.strengthFormula ? `<label class="wide"><span>Зарядов на залп (1–${maxS})</span><input id="sf-count" type="number" min="1" max="${maxS}" value="${Math.min(maxS, mag.value)}"/></label>` : "";

    // ── Цель: корабль из game.user.targets (не сам корабль) ──
    const tgtTok = this._orderTarget?.()
      ?? [...(game.user?.targets ?? [])].find(t => {
        const a = t.actor ?? t.document?.actor;
        return a?.type === "ship" && a.id !== this.actor.id;
      })
      ?? null;
    const tgt = tgtTok?.actor ?? tgtTok?.document?.actor ?? null;
    const face = faceAgainst(this.actor, tgtTok);
    const tgtDef = targetDefence(tgt, face);
    const tgtArm = tgtDef.armour;
    const tgtVSdown = !!tgt?.system?.voidShieldsDown;
    const tgtTempVS = tgtDef.tempVS;
    const tgtVS = tgtDef.blocks;
    const tgtFlicker = Boolean(tgt?.system?.derived?.combat?.flickeringShield);
    const bInfo = readMyBridgeForTarget(this.actor, tgt, item.id);
    const myBridge = bInfo.bridge;
    const lockAimer = bInfo.lockAimer;
    const aimer = (der.aimer || 0) + ownAimer + props.aimerBonus + lockAimer + bInfo.putBacksAimer;
    const crewWeaponBs = (Number(crewT.bsBonus) || 0)
      + (wtKey === "macrobattery" ? (Number(crewT.macroBsBonus) || 0) : wtKey === "lance" ? (Number(crewT.lanceBsBonus) || 0) : wtKey === "torpedo" ? (Number(crewT.torpedoBsBonus) || 0) : 0)
      + (bInfo.lockApplies ? (Number(crewT.lockOnBonus) || 0) : 0);
    const tgtHitPen = readTargetFirePenalty(this.actor, tgt);
    const initialFireMod = (ops.bsMod || 0) + crewWeaponBs + (Number(myBridge.ownBsMod) || 0) + takingShotBs + tgtHitPen;

    const geo = this._fireGeometry(item, tgtTok, effRange, props);
    const ARC_NAMES = { prow: "Нос", dorsal: "Хребет", port: "Левый борт", star: "Правый борт", keel: "Киль" };
    const arcKey = item.system.weapon?.arc || "";
    const GI = { macrobattery: "bright-explosion", lance: "lightning-helix", torpedo: "rocket", nova: "sun", bay: "jet-fighter" };
    const band = geo.band ?? 0;
    const longRangeMod = props.ignoreLongRange ? 0 : -10;
    const tgtImg = tgtTok?.document?.texture?.src || tgt?.img || "";

    const propBadges = [];
    if (mag) propBadges.push(`Погреб ${mag.value}/${mag.max} ${mag.unit}`);
    if (props.nonLethal) propBadges.push("Без урона HI");
    if (props.barrage) propBadges.push(`Шквал ×${props.barrage}`);
    if (props.volkite) propBadges.push("Волкитное ×2");
    if (props.havoc) propBadges.push(`Havoc +${props.havoc}`);
    if (props.devastatingBonus) propBadges.push(`Урон +${props.devastatingBonus}`);
    if (props.chainReactionTargets > 1) propBadges.push(`Крит 1–2: ${props.chainReactionTargets} узла`);
    if (props.lifetakerPerHit) propBadges.push(`Lifetaker −${props.lifetakerPerHit} CP`);
    if (props.terminalPenetration) propBadges.push(`TP(${props.terminalPenetration})`);
    if (props.penetratingArmour && !props.isLance && !isNova) propBadges.push("Игнор брони");
    if (props.penetratingShields && !isTorpedo) propBadges.push("Игнор щитов");
    if (props.penetratingHolofields) propBadges.push("Игнор голополей");
    if (props.isIonDestabilizer) propBadges.push("Ионный взрыв (0 HI, 1 уз./5)");
    if (props.ignoreLongRange) propBadges.push("Турбобатареи");
    if (props.slowReload) propBadges.push("Медл. перезарядка");
    if (crewWeaponBs) propBadges.push(`Таланты +${crewWeaponBs} BS`);
    if (lockAimer) propBadges.push(`Захват цели +${lockAimer}`);
    if (takingShotBs) propBadges.push(`Рассчитанный выстрел +${takingShotBs}`);
    if (bInfo.vulnApplies) propBadges.push("Уязвимость (+1d5, +1 крит)");
    if (tgtHitPen) propBadges.push(`Защита цели ${tgtHitPen}`);
    if (isShipInWarpCombat(this.actor)) propBadges.push("Варп-бой");

    const notes = [];
    if (props.slowReload && slowLeft > 0) {
      notes.push(`⏳ Медленная перезарядка: орудие стреляло недавно и по правилам пропускает этот СХ (выстрел возможен только по решению ГМ).`);
    }
    if (geo.note) notes.push(geo.note);

    const content = `
      <div class="wh-ship-fire sfd">
        <div class="sfd-top">
          <div class="sfd-card sfd-gun">
            <i class="wh-gi gi-${GI[wtKey] || "crosshair"}"></i>
            <div class="sfd-ttl"><b>${esc(item.name)}</b><small>${esc(wtLabel)} · ${esc(ARC_NAMES[arcKey] || "без дуги")}</small></div>
            <div class="sfd-chips"><span>S <b>${w.strength || 0}</b></span><span>Урон <b>${esc(w.damage || "—")}${props.devastatingBonus ? `+${props.devastatingBonus}` : ""}</b></span><span>Крит <b>${w.crit || 0}</b></span><span>Дальн. <b>${effRange} ПЕ</b>${props.rangeBonus ? ` (+${props.rangeBonus})` : ""}</span></div>
            ${propBadges.length ? `<div class="sfd-chips">${propBadges.map(b => `<span>${esc(b)}</span>`).join("")}</div>` : ""}
          </div>
          <div class="sfd-arrow"><i class="wh-gi gi-crosshair"></i></div>
          <div class="sfd-card sfd-tgt ${tgt ? "" : "none"}">
            ${tgt ? `<img src="${esc(tgtImg)}" alt=""/>
            <div class="sfd-ttl"><b>${esc(tgtTok?.name || tgt.name)}</b><small>${esc(tgt.system.shipClass || "")}</small></div>
            <div class="sfd-chips">
              <span class="${tgtVSdown && !tgtTempVS ? "bad" : ""}">Щиты <b>${tgtVSdown ? (tgtTempVS ? `+${tgtTempVS} пси` : "схлопнуты") : `${tgtVS}${tgtTempVS ? ` (+${tgtTempVS} пси)` : ""}${tgtFlicker ? " (мерц.)" : ""}`}</b></span><span>Броня <b>${tgtArm}</b></span>
              ${geo.dist != null ? `<span>Дист. <b>${geo.dist}${esc(geo.unit)}</b></span>` : ""}
              ${geo.arcOk == null ? "" : `<span class="${geo.arcOk ? "good" : "bad"}">${geo.arcOk ? "В дуге" : "Вне дуги"}</span>`}
            </div>` : `<i class="wh-gi gi-targeted"></i><div class="sfd-ttl"><b>Цель не выбрана</b><small>Нажмите «Выбрать цель» — щиты, броня и дистанция подставятся.</small></div>`}
          </div>
        </div>
        ${notes.length ? `<div class="sfd-note ${geo.arcOk === false || geo.outOfRange || (props.slowReload && slowLeft > 0) ? "bad" : ""}">${notes.join(" ")}</div>` : ""}
        <div class="sfd-grid">
          ${warheadRow}
          ${faceControl("sf", tgt, face)}
          ${props.effective || isNova ? `<label><span>Расстояние, ПЕ</span><input id="sf-dist" type="number" value="${geo.dist ?? 0}" min="0"/></label>` : ""}
          <label><span>BS канонира${gunName ? ` <em>${esc(gunName)}</em>` : ""}</span><input id="sf-bs" type="number" value="${gunBS}"/></label>
          ${single ? `<label><span>Одна цель за СХ</span><select id="sf-single"><option value="0">Нет</option><option value="${single}">Да (+${single})</option></select></label>` : ""}
          <label><span>Прицел (Aimer)</span><input id="sf-aim" type="number" value="${aimer}"/></label>
          <label class="wide"><span>Дальность${geo.band != null ? ` <em>по карте</em>` : ""}</span>
            <select id="sf-range">
              <option value="10" ${band === 10 ? "selected" : ""}>Ближе ½ дальности (+10)</option>
              <option value="0" ${band === 0 ? "selected" : ""}>В пределах дальности (0)</option>
              <option value="${longRangeMod}" ${band === -10 ? "selected" : ""}>Дальше дальности (${props.ignoreLongRange ? "0 · Турбобатареи" : "−10"})</option>
              ${(crewT.flags?.voidBallistics || band === -30) ? `<option value="-30" ${band === -30 ? "selected" : ""}>Экстремальная · 2×–3×RNG (−30 · Пустотная баллистика)</option>` : ""}
            </select></label>
          <label><span>Доп. модификатор</span><input id="sf-mod" type="number" value="${initialFireMod}"/></label>
          <label><span>Щиты цели</span><input id="sf-vs" type="number" value="${tgtVS}" min="0"/></label>
          <label><span>Броня цели</span><input id="sf-arm" type="number" value="${tgtArm}" min="0"/></label>
        </div>
        <div class="sfd-total"><span>Шанс попадания</span><b id="sf-total">—</b><small id="sf-break"></small></div>
        <details class="sfd-rules"><summary>Как считаются попадания</summary>
          ${isNova ? "Нова-орудие: −20 к попаданию (учтено). " : ""}Пустотные щиты гасят столько попаданий из залпа, какова их мощность, затем схлопываются. Макробатареи: попаданий = степени успеха (до S), урон складывается, броня вычитается из суммы. Лэнсы: 1 попадание +1 за каждые 3 степени, броня игнорируется. Торпеды: щиты не спасают, броня — по каждой.
        </details>
      </div>`;

    const self = this;
    const dlg = new Dialog({
      title: `Стрельба: ${item.name}`,
      content,
      buttons: {
        retarget: { icon: '<i class="fas fa-crosshairs"></i>', label: tgt ? "Сменить цель" : "Выбрать цель", callback: () => { setTimeout(() => self._aimAndFire(item), 50); } },
        fire: {
          icon: '<i class="fas fa-burst"></i>', label: "Огонь!",
          callback: async html => {
            await this._resolveShipAttack(item, {
              bs:     parseInt(html.find("#sf-bs").val())  || 0,
              aim:    (parseInt(html.find("#sf-aim").val()) || 0) + (Number(html.find("#sf-single").val()) || 0),
              range:  parseInt(html.find("#sf-range").val()) || 0,
              mod:    parseInt(html.find("#sf-mod").val())  || 0,
              shields:parseInt(html.find("#sf-vs").val())   || 0,
              armour: parseInt(html.find("#sf-arm").val())  || 0,
              torpedoItemId: html.find("#sf-torp").val()    || "",
              launchCount: Number(html.find("#sf-count").val() || 0),
              spread: html.find("#sf-area").val() === "-20",
              distance: Number(html.find("#sf-dist").val() || geo.dist || 0),
              face: html.find("#sf-face").val(),
              nova: html.find("#sf-nova").val(),
              tgt
            });
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "fire",
      render: html => {
        bindFace(html, "sf", tgt, tgtTempVS);
        const upd = () => {
          const v = id => parseInt(html.find(id).val()) || 0;
          let nav = 0;
          const torpId = html.find("#sf-torp").val();
          if (torpId) { const t = this.actor.items.get(torpId); nav = Number(torpedoProfile(t?.system?.warhead, t?.system?.navSystem)?.navTR) || 0; }
          const penBS = Number(this.actor.system.derived?.penalties?.bs) || 0;
          const parts = [["BS", v("#sf-bs")], ["прицел", v("#sf-aim") + v("#sf-single")], ["дальность", v("#sf-range")], ["мод.", v("#sf-mod")]];
          if (v("#sf-area")) parts.push(["площадной", -20]);
          if (isNova) parts.push(["нова", -20]);
          if (nav) parts.push(["наведение", nav]);
          if (penBS) parts.push(["штраф", penBS]);
          const total = parts.reduce((s2, [, x]) => s2 + x, 0);
          html.find("#sf-total").text(Math.max(0, total));
          html.find("#sf-break").text(parts.filter(([, x]) => x).map(([l, x]) => `${l} ${x > 0 && l !== "BS" ? "+" : ""}${x}`).join(" · "));
        };
        html.find("input, select").on("input change", upd);
        upd();
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog", "wh-attack-dialog", "wh-ship-fire-dialog"], width: 520, resizable: true });
    dlg.render(true);
  },

  /** Огонь из орудия: перекрестие + подсветка дуги/дальности на карте → клик по цели → окно стрельбы. */
  _aimAndFire(item) {
    if (!item) return;
    if (isNodeDown(item.system)) {
      return ui.notifications.warn(`Орудие «${item.name}» выведено из строя (повреждено, обесточено или уничтожено).`);
    }
    const tok = this.actor.getActiveTokens?.()[0];
    if (!canvas?.ready || !tok) return this._showFireDialog(item);
    let stopOverlay = null;
    let cancelled = false;
    const cleanup = () => {
      cancelled = true;
      stopOverlay?.();
      stopOverlay = null;
    };
    import("../../apps/action-wheel.mjs").then(m => {
      if (cancelled) return;
      if (typeof m.showShipWeaponArc === "function") {
        const stop = m.showShipWeaponArc(tok, item);
        if (cancelled) stop?.();
        else stopOverlay = stop;
      }
    }).catch(err => console.warn("warhammer-dbc | ship overlay:", err));
    beginTargeting(this.actor, item, () => this._showFireDialog(item), "", cleanup);
  },

  /**
   * Геометрия выстрела по токенам (Книга Пустоты v.2, стр. 137–138):
   * 4 сектора по 90°: Нос (±45°), Левый борт (−135°..−45°), Правый борт (+45°..+135°), Корма.
   * Надпалубные — Нос + оба борта (±135°); Носовые на крейсерах и выше — ±135° (кроме торпед/Новы);
   * Бортовые — только свой 90° борт; Килевые — 360°.
   */
  _fireGeometry(item, tgtTok, rng, props = null) {
    const out = { dist: null, unit: "", band: null, arcOk: null, note: "", outOfRange: false };
    const me = this.actor.getActiveTokens?.()[0];
    if (!me || !tgtTok?.center || !canvas?.ready) return out;
    const a = me.center, b = tgtTok.center;
    let d = null;
    try { d = canvas.grid.measurePath([a, b]).distance; } catch (e) { d = null; }
    if (d == null) { const px = Math.hypot(b.x - a.x, b.y - a.y); d = px / canvas.dimensions.size * canvas.dimensions.distance; }
    const units = String(canvas.scene?.grid?.units || "").trim();
    out.dist = Math.round(d * 10) / 10; out.unit = units ? ` ${units}` : "";
    const isVU = /пе|vu|void/i.test(units);
    const hasVoidBallistics = Boolean(this.actor.system?.derived?.crewTalents?.flags?.voidBallistics);
    if (isVU && rng > 0) {
      if (d > rng * 2 && hasVoidBallistics && d <= rng * 3) {
        out.band = -30;
        out.note = `Экстремальная дистанция (${out.dist} ПЕ ≤ ${rng * 3} ПЕ): Пустотная баллистика позволяет огонь с −30 BS.`;
      } else {
        out.band = d < rng / 2 ? 10 : d <= rng ? 0 : (props?.ignoreLongRange ? 0 : -10);
        if (d > rng * (hasVoidBallistics ? 3 : 2)) {
          out.outOfRange = true;
          out.note = `Цель в ${out.dist} ПЕ — больше максимальной дальности орудия (${rng * (hasVoidBallistics ? 3 : 2)} ПЕ).`;
        }
      }
    } else if (rng > 0) {
      out.note = `Шкала сцены — «${esc(units || "клетки")}», не ПЕ: полосу дальности выберите вручную (дальность орудия ${rng} ПЕ).`;
    }
    const arc = item.system.weapon?.arc || "";
    if (arc) {
      const bearing = Math.atan2(b.x - a.x, -(b.y - a.y)) * 180 / Math.PI;
      let rel = bearing - (Number(me.document.rotation) || 0);
      rel = ((rel + 540) % 360) - 180;                       // (−180; 180], + — правый борт
      const ok = evaluateShipWeaponArc(item, this.actor.system.shipType, rel);
      out.arcOk = ok;
      if (!ok) out.note = (out.note ? out.note + " " : "") + `Цель вне дуги орудия (пеленг ${Math.round(rel)}° от носа).`;
    }
    return out;
  },

  // ── Залп макробатарей (объединённый огонь) ──────────────────────────────────
  _showSalvoDialog() {
    const macros = this.actor.items.filter(i => i.type === "component" && i.system.kind === "weapon"
      && i.system.weapon?.wType === "macrobattery" && !isNodeDown(i.system));
    if (macros.length < 2) return ui.notifications.info("Для залпа нужно ≥ 2 исправных макробатарей.");
    const der = this.actor.system.derived || {};
    const ops = this.actor.system.voidStores || {};
    const crewT = der.crewTalents || {};
    const myPsy = der.voidPsychic || {};
    const crewGunFallback = (Number(der.crewRatingOverride) || crewRatingSkill(this.actor.system.crew?.rating, 35))
      + (Number(der.combat?.crBonus) || 0);
    const { value: gunBS, name: gunName } = resolveOfficerStat(
      this.actor, /канонир/i, "bs", { fallback: crewGunFallback, preferRe: /мастер/i }
    );
    const penBS = Number(der.penalties?.bs) || 0;
    const single = Number(der.combat?.singleTargetAimer) || 0;
    const turbo = Boolean(der.combat?.turboBatteries);
    const tTok = this._orderTarget(); const tgtA = tTok ? (tTok.actor ?? tTok.document?.actor) : null;
    const face = faceAgainst(this.actor, tTok);
    const tgtDef = targetDefence(tgtA, face);
    const tgtVS = tgtDef.blocks, tgtArm = tgtDef.armour, tgtTempVS = tgtDef.tempVS;
    const bInfo = readMyBridgeForTarget(this.actor, tgtA, macros.map(m => m.id));
    const aimer = (der.aimer || 0) + bInfo.lockAimer + bInfo.putBacksAimer;
    const crewMacroBs = (Number(crewT.bsBonus) || 0) + (Number(crewT.macroBsBonus) || 0)
      + (bInfo.lockApplies ? (Number(crewT.lockOnBonus) || 0) : 0);
    const takingShotBs = Number(myPsy.nextShotBsBonus) || 0;
    const tgtHitPen = readTargetFirePenalty(this.actor, tgtA);
    const initialSalvoMod = (ops.bsMod || 0) + crewMacroBs + (Number(bInfo.bridge.ownBsMod) || 0) + takingShotBs + tgtHitPen;
    const ARC = { prow: "Нос", dorsal: "Хребет", port: "ЛБ", star: "ПБ", keel: "Киль" };
    const list = macros.map((m, index) => {
      const w = effectiveWeapon(m.system);
      const own = (w.shipProps || m.system.shipProps || []).filter(p => p.key === "aimer").reduce((a, p) => a + (Number(p.rating) || 0), 0);
      const mag = magazineFor(m, this.actor);
      return `<label class="sfd-pick"><input style="width:3.3em" type="number" id="order-${index}" title="Порядок залпа" value="${index+1}" min="1"/><input type="checkbox" data-index="${index}" class="salvo-w" value="${m.id}" checked/><span><b>${esc(m.name)}</b><small>${ARC[w.arc] || "—"} · S${w.strength || 0}${mag ? ` · ${mag.value}/${mag.max} зар.` : ""} · ${esc(w.damage || "—")} · крит ${w.crit || 0}${own ? ` · приц +${own}` : ""}</small></span></label>`;
    }).join("");
    const chips = [["Прицел", `+${aimer}`]];
    if (turbo) chips.push(["Турбобатареи", "дальн. 0"]);
    if (crewMacroBs) chips.push(["Таланты", `+${crewMacroBs} BS`]);
    if (takingShotBs) chips.push(["Рассч. выстрел", `+${takingShotBs}`]);
    if (bInfo.vulnApplies) chips.push(["Уязвимость", "+1d5, +1 крит"]);
    if (tgtHitPen) chips.push(["Защита цели", `${tgtHitPen}`]);
    if (isShipInWarpCombat(this.actor)) chips.push(["Варп-бой", "1d10"]);
    const rangeOpts = [
      [10, "Ближе ½ дальности (+10)"],
      [0, "В пределах дальности (0)", true],
      [turbo ? 0 : -10, `Дальше дальности (${turbo ? "0 · Турбобатареи" : "−10"})`],
      ...(crewT.flags?.voidBallistics ? [[-30, "Экстремальная · 2×–3×RNG (−30 · Пустотная баллистика)"]] : [])
    ];
    this._orderDialog({
      title: "Залп макробатарей", gi: "bright-explosion", name: "Залп макробатарей", sub: `${macros.length} батарей готовы`,
      chips, target: true,
      tgtChips: t => {
        const td = targetDefence(t, face);
        const sDown = Boolean(t.system.voidShieldsDown);
        return [
          ["Щиты", sDown ? (td.tempVS ? `+${td.tempVS} пси` : "схлопнуты") : `${td.blocks}${td.tempVS ? ` (+${td.tempVS} пси)` : ""}`, sDown && !td.tempVS ? "bad" : ""],
          ["Броня", td.armour]
        ];
      },
      fields: `<div class="sfd-picks wide"><small>Номер слева задаёт порядок залпов в щиты.</small>${list}</div>` + faceControl("sv", tgtA, face)
        + this._odField("sv-bs", "BS канонира", gunBS, { note: gunName }) + this._odField("sv-aim", "Прицел (Aimer)", aimer)
        + (single ? this._odField("sv-single","Одна цель за СХ",0,{options:[[0,"Нет",true],[single,`Да (+${single})`]]}) : "")
        + (macros.some(m=>resolveShipWeaponProperties(m,this.actor).effective) ? this._odField("sv-distance","Расстояние, ПЕ",0,{min:0}) : "")
        + this._odField("sv-range", "Дальность", 0, { wide: true, options: rangeOpts })
        + this._odField("sv-mod", "Доп. модификатор", initialSalvoMod) + this._odField("sv-vs", "Щиты цели", tgtVS, { min: 0 }) + this._odField("sv-arm", "Броня цели", tgtArm, { min: 0 }),
      total: v => ({ total: v("#sv-bs") + v("#sv-aim") + v("#sv-single") + v("#sv-range") + v("#sv-mod") + penBS, parts: [["BS", v("#sv-bs")], ["прицел", v("#sv-aim")+v("#sv-single")], ["дальность", v("#sv-range")], ["мод.", v("#sv-mod")], ...(penBS ? [["штраф", penBS]] : [])], extra: "у каждой батареи + свой прицел" }),
      onRender: html => bindFace(html, "sv", tgtA, tgtTempVS),
      totalLabel: "Порог на батарею",
      rules: "Макробатареи бьют одну цель: попадания и урон складываются, щиты гасят попадания в выбранном порядке, броня вычитается из суммы, крит — один на весь залп.",
      fireLabel: "Залп!", fireIcon: "fa-burst", reopen: () => this._showSalvoDialog(),
      onFire: async (html, tgt) => {
        const ids = html.find(".salvo-w:checked").map((_, e) => ({ id: e.value, order: Number(html.find(`#order-${e.dataset.index}`).val()) })).get().sort((a,b) => a.order - b.order).map(r => r.id);
        if (!ids.length) return ui.notifications.warn("Выберите орудия для залпа.");
        await this._resolveSalvo(ids, {
          bs: parseInt(html.find("#sv-bs").val()) || 0, aim: (parseInt(html.find("#sv-aim").val()) || 0) + (Number(html.find("#sv-single").val()) || 0),
          distance: Number(html.find("#sv-distance").val()) || 0,
          range: parseInt(html.find("#sv-range").val()) || 0, mod: parseInt(html.find("#sv-mod").val()) || 0,
          face: html.find("#sv-face").val(),
          shields: parseInt(html.find("#sv-vs").val()) || 0, armour: parseInt(html.find("#sv-arm").val()) || 0, tgt
        });
      }
    });
  }
};
