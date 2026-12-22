// module/sheets/ship/weapons-fire.mjs — прицеливание, геометрия дуг, стрельба и залпы макробатарей.
import { effectiveWeapon } from "../../constants/ship-quality.mjs";
import { crewRatingSkill } from "../../constants/ship.mjs";
import { getShipCrit, torpedoProfile } from "../../constants/ship-combat.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { beginTargeting } from "../../combat/aim.mjs";
import {
  resolveShipWeaponProperties,
  resolveVoidShieldsAndHull,
  markShipWeaponSlowReload,
  clearShipWeaponSlowReload
} from "../../combat/void-combat.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { WTYPE_LABELS, ICO, isNodeDown } from "./constants.mjs";
import { resolveOfficerStat } from "./officers-drop.mjs";

export const ShipWeaponsFireMixin = {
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
    const ownAimer = (item.system.shipProps || []).filter(p => p.key === "aimer").reduce((a, p) => a + (Number(p.rating) || 0), 0);
    const aimer = (der.aimer || 0) + ownAimer;
    const wtKey = w.wType || "macrobattery";
    const isNova = wtKey === "nova";
    const wtLabel = WTYPE_LABELS[wtKey] || wtKey;
    const slowLeft = Number(der.combat?.slowReloadMap?.[item.id]) || 0;

    if (wtKey === "bay") {
      return ui.notifications.info("Ангары запускают эскадрильи через Длительные Действия (см. справочник «Бой»), а не действие Стрельба.");
    }

    // BS канонира: из офицера-канонира (Мастер-канонир / любой «канонир»), если занят; иначе CR + бонус узлов.
    const crewGunFallback = crewRatingSkill(this.actor.system.crew?.rating, 35)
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
        <label><span>Пуск, шт. (≤ S ${w.strength || 0})</span><input id="sf-count" type="number" value="1" min="1"/></label>` : "";

    // ── Цель: корабль из game.user.targets (не сам корабль) ──
    const tgtTok = this._orderTarget?.()
      ?? [...(game.user?.targets ?? [])].find(t => {
        const a = t.actor ?? t.document?.actor;
        return a?.type === "ship" && a.id !== this.actor.id;
      })
      ?? null;
    const tgt = tgtTok?.actor ?? tgtTok?.document?.actor ?? null;
    const tgtVS  = tgt ? (Number(tgt.system.derived?.chars?.voidShields) || 0) : 0;
    const tgtVSdown = !!tgt?.system?.voidShieldsDown;
    const tgtFlicker = Boolean(tgt?.system?.derived?.combat?.flickeringShield);
    const tgtArm = tgt ? (Number(tgt.system.derived?.chars?.armour) || 0) : 0;
    const geo = this._fireGeometry(item, tgtTok, effRange, props);
    const ARC_NAMES = { prow: "Нос", dorsal: "Хребет", port: "Левый борт", star: "Правый борт", keel: "Киль" };
    const arcKey = item.system.weapon?.arc || "";
    const GI = { macrobattery: "bright-explosion", lance: "lightning-helix", torpedo: "rocket", nova: "sun", bay: "jet-fighter" };
    const band = geo.band ?? 0;
    const longRangeMod = props.ignoreLongRange ? 0 : -10;
    const tgtImg = tgtTok?.document?.texture?.src || tgt?.img || "";

    const propBadges = [];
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
              <span class="${tgtVSdown ? "bad" : ""}">Щиты <b>${tgtVSdown ? "схлопнуты" : `${tgtVS}${tgtFlicker ? " (мерц.)" : ""}`}</b></span><span>Броня <b>${tgtArm}</b></span>
              ${geo.dist != null ? `<span>Дист. <b>${geo.dist}${esc(geo.unit)}</b></span>` : ""}
              ${geo.arcOk == null ? "" : `<span class="${geo.arcOk ? "good" : "bad"}">${geo.arcOk ? "В дуге" : "Вне дуги"}</span>`}
            </div>` : `<i class="wh-gi gi-targeted"></i><div class="sfd-ttl"><b>Цель не выбрана</b><small>Нажмите «Выбрать цель» — щиты, броня и дистанция подставятся.</small></div>`}
          </div>
        </div>
        ${notes.length ? `<div class="sfd-note ${geo.arcOk === false || geo.outOfRange || (props.slowReload && slowLeft > 0) ? "bad" : ""}">${notes.join(" ")}</div>` : ""}
        <div class="sfd-grid">
          ${warheadRow}
          <label><span>BS канонира${gunName ? ` <em>${esc(gunName)}</em>` : ""}</span><input id="sf-bs" type="number" value="${gunBS}"/></label>
          <label><span>Прицел (Aimer)</span><input id="sf-aim" type="number" value="${aimer}"/></label>
          <label class="wide"><span>Дальность${geo.band != null ? ` <em>по карте</em>` : ""}</span>
            <select id="sf-range">
              <option value="10" ${band === 10 ? "selected" : ""}>Ближе ½ дальности (+10)</option>
              <option value="0" ${band === 0 ? "selected" : ""}>В пределах дальности (0)</option>
              <option value="${longRangeMod}" ${band === -10 ? "selected" : ""}>Дальше дальности (${props.ignoreLongRange ? "0 · Турбобатареи" : "−10"})</option>
            </select></label>
          <label><span>Доп. модификатор</span><input id="sf-mod" type="number" value="0"/></label>
          <label><span>Щиты цели</span><input id="sf-vs" type="number" value="${tgtVSdown ? 0 : tgtVS}" min="0"/></label>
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
              aim:    parseInt(html.find("#sf-aim").val()) || 0,
              range:  parseInt(html.find("#sf-range").val()) || 0,
              mod:    parseInt(html.find("#sf-mod").val())  || 0,
              shields:parseInt(html.find("#sf-vs").val())   || 0,
              armour: parseInt(html.find("#sf-arm").val())  || 0,
              torpedoItemId: html.find("#sf-torp").val()    || "",
              launchCount:   parseInt(html.find("#sf-count").val()) || 1,
              tgt
            });
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "fire",
      render: html => {
        const upd = () => {
          const v = id => parseInt(html.find(id).val()) || 0;
          let nav = 0;
          const torpId = html.find("#sf-torp").val();
          if (torpId) { const t = this.actor.items.get(torpId); nav = Number(torpedoProfile(t?.system?.warhead, t?.system?.navSystem)?.navTR) || 0; }
          const penBS = Number(this.actor.system.derived?.penalties?.bs) || 0;
          const parts = [["BS", v("#sf-bs")], ["прицел", v("#sf-aim")], ["дальность", v("#sf-range")], ["мод.", v("#sf-mod")]];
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
    if (isVU && rng > 0) {
      out.band = d <= rng / 2 ? 10 : d <= rng ? 0 : (props?.ignoreLongRange ? 0 : -10);
      if (d > rng * 2) { out.outOfRange = true; out.note = `Цель в ${out.dist} ПЕ — больше двойной дальности орудия (${rng * 2} ПЕ).`; }
    } else if (rng > 0) {
      out.note = `Шкала сцены — «${esc(units || "клетки")}», не ПЕ: полосу дальности выберите вручную (дальность орудия ${rng} ПЕ).`;
    }
    const arc = item.system.weapon?.arc || "";
    if (arc) {
      const bearing = Math.atan2(b.x - a.x, -(b.y - a.y)) * 180 / Math.PI;
      let rel = bearing - (Number(me.document.rotation) || 0);
      rel = ((rel + 540) % 360) - 180;                       // (−180; 180], + — правый борт
      const wt = item.system.weapon?.wType || "";
      const st = String(this.actor.system?.derived?.shipType || this.actor.system?.shipType || "");
      const isEscort = st === "transport" || st === "raider" || st === "frigate";
      const prowWide = !isEscort && wt !== "nova" && (wt !== "torpedo" || st === "battleship");
      const ok = arc === "keel" ? true
        : arc === "dorsal" ? Math.abs(rel) <= 135
        : arc === "prow" ? (prowWide ? Math.abs(rel) <= 135 : Math.abs(rel) <= 45)
        : arc === "star" ? (rel >= 45 && rel <= 135)
        : arc === "port" ? (rel <= -45 && rel >= -135)
        : Math.abs(rel) <= 135;
      out.arcOk = ok;
      if (!ok) out.note = (out.note ? out.note + " " : "") + `Цель вне дуги орудия (пеленг ${Math.round(rel)}° от носа).`;
    }
    return out;
  },

  async _resolveShipAttack(item, o) {
    if (isNodeDown(item.system)) {
      return ui.notifications.warn(`Орудие «${item.name}» выведено из строя.`);
    }
    const w     = effectiveWeapon(item.system);
    const props = resolveShipWeaponProperties(item, this.actor);
    const wt    = w.wType || "macrobattery";
    const S     = Number(w.strength) || 1;
    // По правилам (полуразрушенный корабль): S всех орудий вдвое с округлением ВВЕРХ.
    const effS = this.actor.system.derived?.penalties?.strengthHalved ? Math.max(1, Math.ceil(S / 2)) : S;
    // Торпеда (боеголовка + наведение) — переопределяет урон/крит/TP/рейтинг наведения.
    const torpItem = (wt === "torpedo" && o.torpedoItemId) ? this.actor.items.get(o.torpedoItemId) : null;
    const torp = torpItem ? torpedoProfile(torpItem.system.warhead, torpItem.system.navSystem) : null;
    // Сколько торпед фактически запущено (≤ effS, ≤ остаток). Если запас исчерпан — запуск невозможен.
    const torpAvail  = torpItem ? Math.max(0, Number(torpItem.system.quantity) || 0) : 0;
    if (torp && torpAvail <= 0) {
      return ui.notifications.warn(`Торпеды «${torpItem.name}» исчерпаны (0 шт.) — выберите другой боезапас или соберите новые.`);
    }
    const launched   = torp ? Math.max(1, Math.min(o.launchCount || 1, effS, torpAvail)) : 0;
    if (wt === "torpedo") {
      const { reserveTorpedoes } = await import("../../helpers/ship-ammo.mjs");
      if (!torp || !await reserveTorpedoes(torpItem, launched)) {
        return ui.notifications.warn("Пуск отменён. Проверьте остаток торпед.");
      }
    }
    const rawDmg = torp?.dmg || w.damage || "";
    const critN  = torp ? (Number(torp.crit) || 0) : (Number(w.crit) || 0);
    // Terminal Penetration (X) по Книге Пустоты v.2 (стр. 6, 195): однократный переброс кубов урона ≤ X (НЕ вычитание брони!).
    const tpReroll = Math.max(torp ? (Number(torp.tp) || 0) : 0, props.terminalPenetration);
    const warheadIgnoreArmour = !!torp?.ignoreArmour;
    const navTR = torp ? (Number(torp.navTR) || 0) : 0;
    // Особые безуроновые боеголовки (Кровопийца, Взломщик): не наносим фиктивный 1d10 урон Прочности.
    const noHullDmg = Boolean(torp && !String(torp.dmg || "").trim());
    // Очищаем формулу урона от лишнего текста (тип урона и т.п.): «2d10+12 R» → «2d10+12».
    const dmgMatch = String(rawDmg).match(/\(?\d*\s*d\s*\d+\s*(?:[+\-]\s*\d+)?\)?\s*(?:[*x×]\s*\d+)?/i);
    let dmgF  = noHullDmg ? "" : ((dmgMatch ? dmgMatch[0] : rawDmg).replace(/\s+/g, "").replace(/[x×]/i, "*") || "1d10");
    if (dmgF && tpReroll > 0) dmgF = dmgF.replace(/(\d*d\d+)(?!r)/i, `$1ro<=${tpReroll}`);
    if (dmgF && props.devastatingBonus > 0) dmgF = `${dmgF}+${props.devastatingBonus}`;
    const penBS = Number(this.actor.system.derived?.penalties?.bs) || 0;
    const novaPenalty = wt === "nova" ? -20 : 0;
    const threshold = o.bs + o.aim + o.range + o.mod + novaPenalty + navTR + penBS;
    const roll = await (new Roll("1d100")).evaluate();
    const rv   = roll.total;
    const { success: hit, deg } = evalTest(rv, threshold);
    const allRolls = [roll];

    let hitsRaw = 0, ignoreArmour = false, shieldsApply = true, sumDamage = true;
    if (wt === "lance")        { hitsRaw = 1 + Math.floor(deg / 3); ignoreArmour = true;  sumDamage = false; }
    else if (wt === "torpedo") { hitsRaw = Math.min(deg, launched); ignoreArmour = warheadIgnoreArmour; shieldsApply = false; sumDamage = false; }
    else if (wt === "nova")    {
      // Нова-орудие (стр. 139): при попадании с 3+ СУ — 1d5+2 попаданий вместо 1d5; при промахе бросок не делаем.
      if (hit) {
        const novaFormula = deg >= 3 ? "1d5+2" : "1d5";
        hitsRaw = (await (new Roll(novaFormula)).evaluate().then(r => { allRolls.push(r); return r.total; }));
      }
      ignoreArmour = true; sumDamage = false;
    }
    else                       { hitsRaw = deg; }                 // макробатарея и пр.
    if (props.penetratingArmour || props.isIonDestabilizer) ignoreArmour = true;
    if (props.penetratingShields) shieldsApply = false;
    hitsRaw = Math.min(hitsRaw, wt === "nova" ? hitsRaw : effS);
    const effArmour = Math.max(0, o.armour);
    const targetFlickering = Boolean(o.tgt?.system?.derived?.combat?.flickeringShield);

    let body;
    if (!hit) {
      body = `<div class="roll-outcome"><span class="roll-failure">Промах</span></div>`;
      // Нова даже при промахе может задеть — памятка
      if (wt === "nova") body += `<div class="roll-threshold" style="font-size:0.82em;">Нова: точка смещается на 1 ПЕ (чёт — от стрелка, нечёт — к стрелку); суда в 1 ПЕ от точки получают 1d5 попаданий.</div>`;
    } else {
      let shieldsUsed = 0;
      let flickerFailed = 0;
      const flickerRolls = [];
      if (shieldsApply && o.shields > 0 && hitsRaw > 0) {
        const shieldChecks = Math.min(o.shields, hitsRaw);
        if (targetFlickering) {
          for (let sIdx = 0; sIdx < shieldChecks; sIdx++) {
            const fr = await (new Roll("1d10")).evaluate();
            allRolls.push(fr);
            flickerRolls.push(fr.total);
            if (fr.total <= 3) flickerFailed++;
            else shieldsUsed++;
          }
        } else {
          shieldsUsed = shieldChecks;
        }
      }
      let hitsAfter = Math.max(0, hitsRaw - shieldsUsed);
      const hitsBeforeVolkite = hitsAfter;
      if (props.volkite && hitsAfter > 0) hitsAfter *= 2;

      let totalHI = 0, critByNova = 0, ionUnpowered = 0;
      const dmgParts = [];
      if (!noHullDmg) {
        for (let i = 0; i < hitsAfter; i++) {
          let dr;
          try {
            dr = await (new Roll(dmgF)).evaluate();
          } catch (e) {
            ui.notifications.warn(`Неверная формула урона орудия «${item.name}»: «${w.damage}». Использую 1d10.`);
            dr = await (new Roll("1d10")).evaluate();
          }
          allRolls.push(dr);
          dmgParts.push(dr.total);
          if (!props.isIonDestabilizer) {
            if (wt === "nova" && dr.dice?.[0]?.results?.some(d => d.result >= 10)) critByNova++;
            if (wt === "torpedo" && critN && dr.dice?.[0]?.results?.some(d => d.result >= critN)) critByNova++;
          }
        }
        if (props.isIonDestabilizer) {
          const ionSum = dmgParts.reduce((a, b) => a + b, 0);
          ionUnpowered = Math.floor(ionSum / 5);
          totalHI = 0;
        } else if (sumDamage) {
          const sum = dmgParts.reduce((a, b) => a + b, 0);
          totalHI = ignoreArmour ? sum : Math.max(0, sum - effArmour);
        } else {
          totalHI = dmgParts.reduce((a, b) => a + (ignoreArmour ? b : Math.max(0, b - effArmour)), 0);
        }
      }

      // Критическое попадание (только если хотя бы одно попадание прошло сквозь щиты и не Ионный взрыв)
      let critSection = "";
      let critRollVal = 0;
      const critTgtAttr = o.tgt?.uuid ? ` data-target-uuid="${esc(o.tgt.uuid)}"` : "";
      const critHappens = !props.isIonDestabilizer && hitsAfter > 0 && (wt !== "nova" && wt !== "torpedo" && critN && deg >= critN);
      if (critHappens || critByNova > 0) {
        const cr = await (new Roll("1d5")).evaluate();
        allRolls.push(cr);
        critRollVal = Math.min(11, cr.total + props.havoc);
        const ce = getShipCrit(critRollVal);
        const critCount = (critRollVal === 1 || critRollVal === 2) ? props.chainReactionTargets : 1;
        const countAttr = critCount > 1 ? ` data-crit-count="${critCount}"` : "";
        const havocNote = props.havoc ? ` + ${props.havoc} (Havoc) = <b>${critRollVal}</b>` : ` = <b>${critRollVal}</b>`;
        const chainNote = critCount > 1 ? ` · <b>бьёт по ${critCount} узлам!</b>` : "";
        const extra = critByNova > 1 ? ` (×${critByNova} крит. — для нова/торпед бросьте отдельно)` : "";
        critSection = `<div class="roll-damage-section"><div class="roll-damage-label">${ICO.crit} КРИТ! 1d5 (${cr.total})${havocNote} — ${esc(ce?.name || "")}${chainNote}${extra}</div><div class="roll-distort-desc">${esc(ce?.text || "")}</div><button class="wh-ship-crit-apply-btn" type="button" data-crit-roll="${critRollVal}"${countAttr}${critTgtAttr}>⚡ Применить крит${critCount > 1 ? ` (×${critCount})` : ""} к узлу → ${esc(o.tgt?.name || "отмеченной цели")}</button></div>`;
      }
      // Крит без урона Прочности всё равно наносит 1 очко Прочности.
      if (!props.isIonDestabilizer && (critHappens || critByNova > 0) && totalHI === 0) totalHI = 1;

      const extraCpLoss = (!props.isIonDestabilizer && props.lifetakerPerHit > 0 && hitsAfter > 0)
        ? (hitsAfter * props.lifetakerPerHit)
        : 0;
      const cpExtraAttr = extraCpLoss > 0 ? ` data-cp-extra="${extraCpLoss}"` : "";

      // Особые эффекты боеголовок торпед (Книга Пустоты v.2, стр. 138–139, 195).
      let warheadFx = "";
      if (torp && hitsAfter > 0) {
        if (torp.id === "melta") {
          warheadFx = `<div class="roll-distort-desc">🔥 <b>Мельта-боеголовка:</b> случайный узел цели автоматически охвачен <b>Пожаром</b>!</div>`;
        } else if (torp.id === "virus" && totalHI > 0) {
          const vcp = await new Roll("3d10").evaluate(), vcm = await new Roll("2d10").evaluate();
          allRolls.push(vcp, vcm);
          warheadFx = `<div class="roll-distort-desc">☣️ <b>Вирусная боеголовка:</b> экипаж цели дополнительно теряет <b>${vcp.total} CP</b> и <b>${vcm.total} CM</b>!</div>`;
        } else if (torp.id === "vortex") {
          const vcm = await new Roll("1d5").evaluate();
          allRolls.push(vcm);
          warheadFx = `<div class="roll-distort-desc">🌀 <b>Вортексная боеголовка:</b> броня проигнорирована, цель дополнительно теряет <b>${vcm.total} CM</b>.</div>`;
        } else if (torp.id === "boarding") {
          warheadFx = `<div class="roll-distort-desc">⚔️ <b>Абордажная торпеда:</b> партия пробила обшивку — проведите бесплатный «Ударил-отступил» (+10).</div>`;
        } else if (torp.id === "atomic") {
          warheadFx = `<div class="roll-distort-desc">☢️ <b>Атомная боеголовка:</b> колоссальный термоядерный удар; при повреждении пусковых аппаратов боеголовка взрывается (Tech-Use −10).</div>`;
        } else if (torp.id === "drukhari") {
          warheadFx = `<div class="roll-distort-desc">🩸 <b>Кровопийца (друкхари):</b> цель теряет <b>−${hitsAfter * 2} SPD</b> и <b>−${hitsAfter * 30}</b> к броскам на увеличение скорости (${hitsAfter} поп.). Снять — Срочным ремонтом.</div>`;
        } else if (torp.id === "sonic") {
          warheadFx = `<div class="roll-distort-desc">🔊 <b>Звуковая (эльдар):</b> урон полностью игнорирует броню цели.</div>`;
        } else if (torp.id === "hacker") {
          const hk = await new Roll(`1d5+${Math.max(0, deg - 1)}`).evaluate();
          allRolls.push(hk);
          warheadFx = `<div class="roll-distort-desc">⚡ <b>Взломщик:</b> хакерская атака выводит из строя <b>${hk.total}</b> случайных систем цели (1d5 + ${Math.max(0, deg - 1)} доп. СУ).</div>`;
        }
      }

      const tgtAttr = o.tgt?.uuid ? ` data-target-uuid="${esc(o.tgt.uuid)}"` : "";
      const overloaded = shieldsApply && o.shields > 0 && hitsRaw >= o.shields;
      const vsNote = overloaded
        ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--wh-warn, #f2b84b);">Щиты перегружены (${hitsRaw} ≥ ${o.shields}) — схлопнулись. <button class="wh-ship-vs-btn" type="button"${tgtAttr}>Отметить щиты цели схлопнутыми</button></div>`
        : "";
      const flickerNote = flickerRolls.length
        ? `<div class="roll-threshold" style="font-size:0.82em;">Мерцающие щиты цели (1d10: ${flickerRolls.join(", ")})${flickerFailed ? ` — <b>${flickerFailed}</b> лок. перегруз.!` : " — устояли."}</div>`
        : "";
      const volkiteNote = (props.volkite && hitsBeforeVolkite > 0)
        ? ` · <b>Волкитное ×2 = ${hitsAfter}</b>`
        : "";
      const lifetakerNote = extraCpLoss > 0
        ? `<div class="roll-threshold" style="font-size:0.82em;">💀 <b>Забирающее жизни:</b> доп. потери экипажа <b>−${extraCpLoss} CP</b> (${hitsAfter} поп. × ${props.lifetakerPerHit}).</div>`
        : "";
      const dtParts = dmgParts.length ? ` <span style="opacity:.7">[${dmgParts.join(" + ")}]</span>` : "";
      const armourNote = noHullDmg ? "особый эффект без урона Прочности"
        : props.isIonDestabilizer ? "Ионный взрыв: игнор брони, 0 HI"
        : ignoreArmour ? `игнор брони${tpReroll ? ` · TP(${tpReroll})` : ""}`
        : `броня ${effArmour}${tpReroll ? ` · TP(${tpReroll}): переброс кубов ≤${tpReroll}` : ""}`;
      const damageBlock = props.isIonDestabilizer
        ? `<div class="roll-damage-section">
            <div class="roll-damage-label">⚡ Ионный взрыв: сумма <b>${dmgParts.reduce((a, b) => a + b, 0)}</b>${dtParts} → обесточено узлов: <b>${ionUnpowered}</b> (0 HI)</div>
            ${ionUnpowered > 0 ? `<button class="wh-ship-ion-btn" type="button" data-ion-count="${ionUnpowered}"${tgtAttr}>⚡ Обесточить ${ionUnpowered} узл. → ${esc(o.tgt?.name || "отмеченной цели")}</button>` : ""}
          </div>`
        : (!noHullDmg ? `<div class="roll-damage-section">
            <div class="roll-damage-label">${ICO.dmg} Урон Прочности: <b>${totalHI}</b>${dtParts}${extraCpLoss ? ` · <b>−${extraCpLoss} CP</b>` : ""}</div>
            ${(totalHI > 0 || extraCpLoss > 0) ? `<button class="wh-ship-dmg-btn" type="button" data-hi="${totalHI}"${cpExtraAttr}${tgtAttr}>${ICO.dmg} Применить ${totalHI} HI${extraCpLoss ? ` + −${extraCpLoss} CP` : ""} → ${esc(o.tgt?.name || "отмеченной цели")}</button>` : ""}
          </div>` : "");
      body = `
        <div class="roll-outcome"><span class="roll-success">${ICO.hit} Попадание — ${deg} ст. успеха</span></div>
        <div class="roll-threshold">Попаданий: <b>${hitsRaw}</b>${shieldsUsed ? ` ${ICO.shield} −щиты ${shieldsUsed} = <b>${hitsBeforeVolkite}</b>` : ""}${volkiteNote} · ${armourNote}</div>
        ${flickerNote}${lifetakerNote}${damageBlock}
        ${warheadFx}
        ${critSection}${vsNote}`;
    }

    if (props.slowReload) {
      await markShipWeaponSlowReload(this.actor, item.id, 2);
      body += `<div class="roll-threshold" style="font-size:0.82em;opacity:.85;">⏳ <b>Медленная перезарядка:</b> орудие пропустит следующий СХ.</div>`;
    }

    const subline = `${WTYPE_LABELS[wt] || wt} · S ${S}${critN ? ` · Крит ${critN}${(wt === "torpedo" || wt === "nova") ? "+" : ""}` : ""}${torp ? ` · ${ICO.torp} ${torp.label} ×${launched}${navTR ? ` (наведение +${navTR})` : ""}` : ""}`;
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${ICO.torp} ${esc(item.name)} — Стрельба</div>
          <div class="roll-threshold">${subline}</div>
          <div class="roll-threshold">BS ${o.bs}${o.aim ? ` ${o.aim > 0 ? "+" : ""}${o.aim} приц.` : ""}${o.range ? ` ${o.range > 0 ? "+" : ""}${o.range} дальн.` : ""}${o.mod ? ` ${o.mod > 0 ? "+" : ""}${o.mod}` : ""}${novaPenalty ? ` ${novaPenalty} нова` : ""}${navTR ? ` ${navTR > 0 ? "+" : ""}${navTR} навед.` : ""}${penBS ? ` ${penBS > 0 ? "+" : ""}${penBS} штраф` : ""} → Порог <b>${threshold}</b></div>
          <div class="roll-dice">${ICO.dice} 1d100: <b>${rv}</b></div>
          ${body}
        </div>`,
      rolls: allRolls, sound: CONFIG.sounds.dice
    }, rollMode));
  },

  // ── Залп макробатарей (объединённый огонь) ──────────────────────────────────
  _showSalvoDialog() {
    const macros = this.actor.items.filter(i => i.type === "component" && i.system.kind === "weapon"
      && i.system.weapon?.wType === "macrobattery" && !isNodeDown(i.system));
    if (macros.length < 2) return ui.notifications.info("Для залпа нужно ≥ 2 исправных макробатарей.");
    const crewGunFallback = crewRatingSkill(this.actor.system.crew?.rating, 35)
      + (Number(this.actor.system.derived?.combat?.crBonus) || 0);
    const { value: gunBS, name: gunName } = resolveOfficerStat(
      this.actor, /канонир/i, "bs", { fallback: crewGunFallback, preferRe: /мастер/i }
    );
    const aimer = this.actor.system.derived?.aimer || 0;
    const penBS = Number(this.actor.system.derived?.penalties?.bs) || 0;
    const turbo = Boolean(this.actor.system.derived?.combat?.turboBatteries);
    const tTok = this._orderTarget(); const tgtA = tTok ? (tTok.actor ?? tTok.document?.actor) : null;
    const tgtVS  = tgtA && !tgtA.system.voidShieldsDown ? (Number(tgtA.system.derived?.chars?.voidShields) || 0) : 0;
    const tgtArm = tgtA ? (Number(tgtA.system.derived?.chars?.armour) || 0) : 0;
    const ARC = { prow: "Нос", dorsal: "Хребет", port: "ЛБ", star: "ПБ", keel: "Киль" };
    const list = macros.map(m => {
      const w = effectiveWeapon(m.system);
      const own = (m.system.shipProps || []).filter(p => p.key === "aimer").reduce((a, p) => a + (Number(p.rating) || 0), 0);
      return `<label class="sfd-pick"><input type="checkbox" class="salvo-w" value="${m.id}" checked/><span><b>${esc(m.name)}</b><small>${ARC[w.arc] || "—"} · S${w.strength || 0} · ${esc(w.damage || "—")} · крит ${w.crit || 0}${own ? ` · приц +${own}` : ""}</small></span></label>`;
    }).join("");
    this._orderDialog({
      title: "Залп макробатарей", gi: "bright-explosion", name: "Залп макробатарей", sub: `${macros.length} батарей готовы`,
      chips: [["Прицел", `+${aimer}`], ...(turbo ? [["Турбобатареи", "дальн. 0"]] : [])], target: true,
      tgtChips: t => [["Щиты", t.system.voidShieldsDown ? "схлопнуты" : (Number(t.system.derived?.chars?.voidShields) || 0), t.system.voidShieldsDown ? "bad" : ""], ["Броня", Number(t.system.derived?.chars?.armour) || 0]],
      fields: `<div class="sfd-picks wide">${list}</div>`
        + this._odField("sv-bs", "BS канонира", gunBS, { note: gunName }) + this._odField("sv-aim", "Прицел (Aimer)", aimer)
        + this._odField("sv-range", "Дальность", 0, { wide: true, options: [[10, "Ближе ½ дальности (+10)"], [0, "В пределах дальности (0)", true], [turbo ? 0 : -10, `Дальше дальности (${turbo ? "0 · Турбобатареи" : "−10"})`]] })
        + this._odField("sv-mod", "Доп. модификатор", 0) + this._odField("sv-vs", "Щиты цели", tgtVS, { min: 0 }) + this._odField("sv-arm", "Броня цели", tgtArm, { min: 0 }),
      total: v => ({ total: v("#sv-bs") + v("#sv-aim") + v("#sv-range") + v("#sv-mod") + penBS, parts: [["BS", v("#sv-bs")], ["прицел", v("#sv-aim")], ["дальность", v("#sv-range")], ["мод.", v("#sv-mod")], ...(penBS ? [["штраф", penBS]] : [])], extra: "у каждой батареи + свой прицел" }),
      totalLabel: "Порог на батарею",
      rules: "Макробатареи бьют одну цель: попадания и урон складываются, щиты гасят слабейшие попадания, броня вычитается из суммы, крит — один на весь залп.",
      fireLabel: "Залп!", fireIcon: "fa-burst", reopen: () => this._showSalvoDialog(),
      onFire: async (html, tgt) => {
        const ids = html.find(".salvo-w:checked").map((_, e) => e.value).get();
        if (!ids.length) return ui.notifications.warn("Выберите орудия для залпа.");
        await this._resolveSalvo(ids, {
          bs: parseInt(html.find("#sv-bs").val()) || 0, aim: parseInt(html.find("#sv-aim").val()) || 0,
          range: parseInt(html.find("#sv-range").val()) || 0, mod: parseInt(html.find("#sv-mod").val()) || 0,
          shields: parseInt(html.find("#sv-vs").val()) || 0, armour: parseInt(html.find("#sv-arm").val()) || 0, tgt
        });
      }
    });
  },

  async _resolveSalvo(ids, o) {
    const rollMode = chatMode();
    const allRolls = [];
    const penBS = Number(this.actor.system.derived?.penalties?.bs) || 0;
    const halfS = !!this.actor.system.derived?.penalties?.strengthHalved;
    const cleanDmg = (raw) => { const m = String(raw || "").match(/\(?\d*\s*d\s*\d+\s*(?:[+\-]\s*\d+)?\)?\s*(?:[*x×]\s*\d+)?/i); return (m ? m[0] : raw || "1d10").replace(/\s+/g, "").replace(/[x×]/i, "*") || "1d10"; };
    const hits = [];
    const lines = [];
    for (const id of ids) {
      const it = this.actor.items.get(id); if (!it || isNodeDown(it.system)) continue;
      const w = effectiveWeapon(it.system);
      const props = resolveShipWeaponProperties(it, this.actor);
      const rawS = Number(w.strength) || 1;
      const S = halfS ? Math.max(1, Math.ceil(rawS / 2)) : rawS;
      const critN = Number(w.crit) || 0;
      const own = (it.system.shipProps || []).filter(p => p.key === "aimer").reduce((a, p) => a + (Number(p.rating) || 0), 0);
      const thr = o.bs + o.aim + o.range + o.mod + own + penBS;
      const roll = await new Roll("1d100").evaluate(); allRolls.push(roll);
      if (props.slowReload) await markShipWeaponSlowReload(this.actor, it.id, 2);
      const test = evalTest(roll.total, thr);
      if (!test.success) { lines.push(`<div class="roll-threshold" style="font-size:0.82em;opacity:.8;">${esc(it.name)}: ${roll.total} vs ${thr} — промах</div>`); continue; }
      const deg = test.deg;
      const wHits = Math.min(deg, S);
      let dmgF = cleanDmg(w.damage);
      if (props.terminalPenetration > 0) dmgF = dmgF.replace(/(\d*d\d+)(?!r)/i, `$1ro<=${props.terminalPenetration}`);
      if (props.devastatingBonus > 0) dmgF = `${dmgF}+${props.devastatingBonus}`;
      const wDmgs = [];
      for (let i = 0; i < wHits; i++) { let dr; try { dr = await new Roll(dmgF).evaluate(); } catch (e) { dr = await new Roll("1d10").evaluate(); } allRolls.push(dr); wDmgs.push(dr.total); hits.push({ damage: dr.total, formula: dr.formula, props, crit: critN && deg >= critN }); }
      lines.push(`<div class="roll-threshold" style="font-size:0.82em;">${esc(it.name)}: ${deg} ст. → ${wHits} поп. [${wDmgs.join("+")}]${(!props.isIonDestabilizer && critN && deg >= critN) ? ` <b>крит!</b>` : ""}</div>`);
    }
    const targetFlickering = Boolean(o.tgt?.system?.derived?.combat?.flickeringShield);
    const flickerRolls = [];
    if (targetFlickering && o.shields > 0 && hits.length > 0) {
      const checks = Math.min(o.shields, hits.length);
      for (let i = 0; i < checks; i++) {
        const fr = await new Roll("1d10").evaluate();
        allRolls.push(fr);
        flickerRolls.push(fr.total);
      }
    }
    // Сортируем вместе с источником попадания. При равном уроне сохраняем
    // порядок батарей и знаем, какое именно попадание задержал щит.
    const ordered = [...hits].sort((a, b) => a.damage - b.damage);
    const salvoRes = resolveVoidShieldsAndHull({
      rawDamages: ordered.map(h => h.damage),
      voidShields: o.shields,
      shieldsApply: true,
      sumDamage: true,
      flickeringShield: targetFlickering,
      flickerRolls
    });
    const shieldsUsed = salvoRes.shieldsUsed;
    const passed = [];
    let volkiteExtra = 0;
    for (const [index, hit] of ordered.entries()) {
      if (index < o.shields && !salvoRes.flickerDetails[index]?.failed) continue;
      passed.push(hit);
      if (hit.props.volkite) {
        const extra = await new Roll(hit.formula).evaluate();
        allRolls.push(extra);
        passed.push({ ...hit, damage: extra.total });
        volkiteExtra++;
      }
    }
    const kinetic = passed.filter(h => !h.props.isIonDestabilizer);
    const ion = passed.filter(h => h.props.isIonDestabilizer);
    const isIonSalvo = ion.length > 0 && !kinetic.length;
    const sum = group => group.reduce((n, hit) => n + hit.damage, 0);
    const normal = kinetic.filter(h => !h.props.penetratingArmour);
    const allIgnoreArmour = !normal.length;
    let totalHI = sum(kinetic) - Math.min(sum(normal), Math.max(0, o.armour || 0));
    const extraCpLoss = kinetic.reduce((n, h) => n + (h.props.lifetakerPerHit || 0), 0);
    const ionUnpoweredCount = Math.floor(sum(ion) / 5);
    const critical = kinetic.filter(h => h.crit);
    const maxHavoc = Math.max(0, ...critical.map(h => h.props.havoc || 0));
    const maxCritTargets = Math.max(1, ...critical.map(h => h.props.chainReactionTargets || 1));
    const cpExtraAttr = extraCpLoss > 0 ? ` data-cp-extra="${extraCpLoss}"` : "";
    const tgtAttr = o.tgt?.uuid ? ` data-target-uuid="${esc(o.tgt.uuid)}"` : "";
    let critSection = "";
    const doCrit = critical.length > 0;
    if (doCrit) {
      const cr = await new Roll("1d5").evaluate(); allRolls.push(cr);
      const critVal = Math.min(11, cr.total + maxHavoc);
      const ce = getShipCrit(critVal);
      if (totalHI === 0) totalHI = 1;
      const critCount = (critVal === 1 || critVal === 2) ? maxCritTargets : 1;
      const countAttr = critCount > 1 ? ` data-crit-count="${critCount}"` : "";
      critSection = `<div class="roll-damage-section"><div class="roll-damage-label">${ICO.crit} КРИТ! 1d5 (${cr.total})${maxHavoc ? ` + ${maxHavoc} (Havoc)` : ""} = <b>${critVal}</b> — ${esc(ce?.name || "")}${critCount > 1 ? ` · <b>${critCount} узла</b>` : ""}</div><div class="roll-distort-desc">${esc(ce?.text || "")}</div><button class="wh-ship-crit-apply-btn" type="button" data-crit-roll="${critVal}"${countAttr}${tgtAttr}>⚡ Применить крит${critCount > 1 ? ` (×${critCount})` : ""} к узлу → ${esc(o.tgt?.name || "отмеченной цели")}</button></div>`;
    }
    const overloaded = salvoRes.overloaded;
    const vsNote = overloaded ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--wh-warn, #f2b84b);">Щиты перегружены (${hits.length} ≥ ${o.shields}) — схлопнулись.${o.tgt ? ` <button class="wh-ship-vs-btn" type="button"${tgtAttr}>Отметить щиты цели схлопнутыми</button>` : ""}</div>` : "";
    const ionBlock = ion.length
      ? `<div class="roll-damage-section">
          <div class="roll-damage-label">⚡ Ионный взрыв: обесточено узлов — <b>${ionUnpoweredCount}</b> (0 HI)</div>
          ${ionUnpoweredCount > 0 ? `<button class="wh-ship-ion-btn" type="button" data-ion-count="${ionUnpoweredCount}"${tgtAttr}>⚡ Обесточить ${ionUnpoweredCount} узл. → ${esc(o.tgt?.name || "отмеченной цели")}</button>` : ""}
        </div>`
      : "";
    const dmgBlock = ionBlock + (isIonSalvo ? "" : `<div class="roll-damage-section">
          <div class="roll-damage-label">${ICO.dmg} Урон Прочности: <b>${totalHI}</b>${extraCpLoss ? ` · <b>−${extraCpLoss} CP</b>` : ""}</div>
          ${(totalHI > 0 || doCrit || extraCpLoss > 0) ? `<button class="wh-ship-dmg-btn" type="button" data-hi="${totalHI}"${cpExtraAttr}${tgtAttr}>${ICO.dmg} Применить ${totalHI} HI${extraCpLoss ? ` + −${extraCpLoss} CP` : ""} → ${esc(o.tgt?.name || "отмеченной цели")}</button>` : ""}
        </div>`);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${ICO.crit} Залп макробатарей — ${esc(this.actor.name)}${o.tgt ? ` → ${esc(o.tgt.name)}` : ""}</div>
        <div class="roll-threshold">BS ${o.bs}${o.aim ? ` ${o.aim > 0 ? "+" : ""}${o.aim} приц.` : ""}${o.range ? ` ${o.range > 0 ? "+" : ""}${o.range} дальн.` : ""}${o.mod ? ` ${o.mod > 0 ? "+" : ""}${o.mod}` : ""}${penBS ? ` ${penBS > 0 ? "+" : ""}${penBS} штраф` : ""}</div>
        ${lines.join("")}
        <div class="roll-threshold">Всего попаданий: <b>${hits.length}</b>${shieldsUsed ? ` ${ICO.shield} −щиты ${shieldsUsed}` : ""}${salvoRes.flickerFailed ? ` (мерцание: ${salvoRes.flickerFailed} пробило)` : ""}${volkiteExtra ? ` · Волкитное +${volkiteExtra}` : ""} = <b>${passed.length}</b>${isIonSalvo ? " · Ионный взрыв" : (hits.length && allIgnoreArmour ? " · игнор брони" : ` · броня −${o.armour}`)}</div>
        ${dmgBlock}
        ${critSection}${vsNote}
      </div>`,
      rolls: allRolls, sound: CONFIG.sounds.dice
    }, rollMode));
  }
};

/** Слушатели стрельбы, торпед и залпов макробатарей. */
export function bindWeaponsFireListeners(sheet, html) {
  // Создать новую торпеду (боеголовка + наведение).
  html.find(".ship-create-torpedo").click(async () => {
    const [it] = await sheet.actor.createEmbeddedDocuments("Item", [
      { name: "Новая торпеда", type: "torpedo", system: { warhead: "plasma", navSystem: "standard", quantity: 1 } }
    ]);
    it?.sheet.render(true);
  });

  // Стрельба из орудия — прицеливание и окно атаки.
  html.find(".ship-fire-weapon").click(ev => {
    const it = sheet.actor.items.get(ev.currentTarget.dataset.itemId);
    if (it) sheet._aimAndFire(it);
  });

  // Сбросить статус медленной перезарядки (Slow Reload) вручную.
  html.find(".ship-clear-reload").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const id = ev.currentTarget.dataset.itemId;
    if (!id || !sheet.isEditable) return;
    await clearShipWeaponSlowReload(sheet.actor, id);
    ui.notifications.info("Перезарядка орудия сброшена.");
  });

  html.find(".ship-salvo-roll").click(() => sheet._showSalvoDialog());
}
