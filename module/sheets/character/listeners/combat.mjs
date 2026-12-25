// module/sheets/character/listeners/combat.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners как bindCombat.call(sheet, html) — `this` = лист.
import { _showContestDialog } from "../../../combat/techniques.mjs";
import { bloodDancer } from "../../../elite/wych.mjs";
import { getModEffects, mergeWeaponPropEntries } from "../../../combat/weapon-mods.mjs";
import { handWeaponIds } from "../../../combat/hand-shield.mjs";
import { MELEE_STANCES, MELEE_TECHNIQUES, checkMeleeTechnique, pickMeleeTechniqueWeapon } from "../../../constants/combat.mjs";
import { applyDamageToActor } from "../../../combat/damage.mjs";
import { totalAblativeWounds } from "../../../automation/combat/ablative-undo.mjs";
import { esc } from "../../../helpers/html.mjs";
import { HIT_ZONE_META } from "../qol-helpers.mjs";

const hasActorTalent = (actor, re) => [...(actor?.items ?? [])].some(i => i.type === "talent" && re.test(i.name || ""));

export { HIT_ZONE_META };

export function openZoneDamageDialog(actor, zoneKey) {
  const meta = HIT_ZONE_META[zoneKey];
  if (!actor || !meta) return null;
  game.tooltip?.deactivate?.();
  const abs = actor.system?.absorption || {};
  const ap = Number(abs.armorOnly?.[zoneKey] ?? 0);
  const tb = Number(abs.toughnessBonus ?? 0);
  const soak = Number(abs[zoneKey] ?? (ap + tb));
  const ablative = totalAblativeWounds(actor);
  const activeShield = actor.items?.find?.(i =>
    (i.type === "forcefield" && i.system?.equipped && i.system?.status === "active")
    || ((i.type === "implant" || i.type === "cybernetic")
        && Boolean(typeof i.getFlag === "function" ? i.getFlag("warhammer-dbc", "installed") : i.flags?.["warhammer-dbc"]?.installed)
        && i.system?.shield?.status === "active")
  );
  const activeShieldRating = activeShield
    ? ((activeShield.type === "implant" || activeShield.type === "cybernetic")
        ? (activeShield.system?.shield?.currentRating ?? 0)
        : (activeShield.system?.currentRating ?? 0))
    : 0;

  const content = `
    <div class="wh-zone-dmg-dlg">
      <div class="whz-summary">
        <div><span>ЗОНА (${meta.range})</span><b>${esc(meta.label)}</b></div>
        <div><span>БРОНЯ AP</span><b>${ap}</b></div>
        <div><span>СТОЙКОСТЬ T.b</span><b>${tb}</b></div>
        <div class="is-hi"><span>ПОГЛОЩЕНИЕ</span><b>${soak}</b></div>
      </div>
      ${(ablative > 0 || activeShield) ? `<div class="whz-extra">
        ${ablative > 0 ? `<span><i class="fa-solid fa-shield-heart"></i> Аблативные раны: <b>${ablative}</b></span>` : ""}
        ${activeShield ? `<span><i class="fa-solid fa-bolt"></i> Щит: <b>${esc(activeShield.name)} (${activeShieldRating})</b></span>` : ""}
      </div>` : ""}
      <div class="whz-grid">
        <label><span>Урон (всего)</span><input type="number" name="rawDamage" value="10" min="0" autofocus/></label>
        <label><span>Пробитие (Pen)</span><input type="number" name="penetration" value="0" min="0"/></label>
        <label><span>Тип урона</span>
          <select name="damageType">
            <option value="impact">Ударный (I)</option>
            <option value="rending">Разрывающий (R)</option>
            <option value="energy">Энергетический (E)</option>
            <option value="blast">Взрывной (X)</option>
          </select>
        </label>
        <label><span>Источник (опц.)</span><input type="text" name="source" placeholder="Падение / Ловушка / Огонь"/></label>
      </div>
      <div class="whz-note">Применяет урон через боевой движок: учитывает силовое поле, аблативные раны, крит-таблицу и сохраняет точку отката (Undo).</div>
    </div>`;

  return foundry.applications.api.DialogV2.wait({
    window: { title: `Урон в зону: ${meta.label} (${meta.range})`, icon: "fa-solid fa-crosshairs" },
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-zone-dialog"],
    position: { width: 420 },
    content,
    render: () => {
      game.tooltip?.deactivate?.();
      document.getElementById("tooltip")?.classList?.remove("active");
    },
    buttons: [
      {
        action: "apply",
        label: "Применить урон",
        icon: "fa-solid fa-burst",
        default: true,
        callback: async (_ev, _btn, dlg) => {
          const root = dlg.element;
          const rawDamage = Math.max(0, parseInt(root.querySelector("[name='rawDamage']")?.value) || 0);
          const penetration = Math.max(0, parseInt(root.querySelector("[name='penetration']")?.value) || 0);
          const damageType = root.querySelector("[name='damageType']")?.value || "impact";
          const src = (root.querySelector("[name='source']")?.value || "").trim() || "Прямой урон в зону";
          if (rawDamage <= 0) return;
          await applyDamageToActor(actor, {
            rawDamage,
            penetration,
            damageType,
            hitLocation: meta.hitLocation,
            attackerName: src,
            weaponName: src
          });
        }
      },
      { action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", type: "button" }
    ],
    rejectClose: false
  });
}

export function bindCombat(html) {
  // ── Интерактивные зоны схемы попаданий (клик/Enter — быстрый урон; ПКМ / центр — Paperdoll) ──
  const onZoneActivate = ev => {
    const zone = ev.currentTarget?.dataset?.zone;
    if (!zone || !HIT_ZONE_META[zone]) return;
    ev.preventDefault();
    openZoneDamageDialog(this.actor, zone);
  };
  html.find(".cbx-loc[data-zone]").on("click", onZoneActivate).on("keydown", ev => {
    if (ev.key === "Enter" || ev.key === " ") onZoneActivate(ev);
  }).on("contextmenu", ev => {
    const zone = ev.currentTarget?.dataset?.zone;
    if (!zone || !HIT_ZONE_META[zone]) return;
    ev.preventDefault();
    globalThis.game?.warhammerDBC?.openBodyPaperdoll?.(this.actor, { zone });
  });
  const onPaperdollOpen = ev => {
    ev.preventDefault();
    globalThis.game?.warhammerDBC?.openBodyPaperdoll?.(this.actor, { zone: "body" });
  };
  html.find(".cbx-paperdoll-btn, .cbx-matrix-scan").on("click", onPaperdollOpen).on("keydown", ev => {
    if (ev.key === "Enter" || ev.key === " ") onPaperdollOpen(ev);
  });

  // ── Быстрый переход из карточки Реакций к выбору стойки (подвкладка «Рукопашная») ──
  html.find(".cbx-def-stance").on("click", ev => {
    ev.preventDefault();
    html.find('.cbx-subtab[data-csub="melee"]').trigger("click");
  });
  // ── Усталость ─────────────────────────────────────────────────────────
  html.find(".fatigue-add-btn").click(async ev => {
    ev.preventDefault();
    await this._addFatigue(1);
  });
  html.find(".fatigue-remove-btn").click(async ev => {
    ev.preventDefault();
    await this._removeFatigue(1);
  });
  html.find(".fatigue-rest-btn").click(async ev => {
    ev.preventDefault();
    await this._fatiguePeriodRest();
  });
  html.find(".fatigue-sleep-btn").click(async ev => {
    ev.preventDefault();
    await this._fatigueSleep();
  });

  // ── Приёмы (стойка сохраняется атомарно через submitOnChange формы) ──
  html.find(".technique-btn").click(ev => {
    const tech    = ev.currentTarget.dataset.technique;
    const techDef = MELEE_TECHNIQUES[tech];
    if (!techDef) return;

    const { mainId, offId } = handWeaponIds(this.actor);
    const balModOf = (w) => getModEffects(this.actor, w).balanceMod || 0;
    const pick = pickMeleeTechniqueWeapon(this.actor, techDef, { preferredIds: [mainId, offId], balanceModOf: balModOf });
    const meleeItem = pick.weapon;
    const chk = checkMeleeTechnique(this.actor, techDef, meleeItem, { balanceMod: meleeItem ? balModOf(meleeItem) : 0 });
    if (!chk.ok) {
      ui.notifications.warn(chk.reason);
      return;
    }

    const stance    = this.actor.system.meleeStance || "standard";
    const stanceDef = MELEE_STANCES[stance];

    // Проверка обязательных свойств оружия для приёма (например, «Пила»: Tearing или Power Field)
    if (Array.isArray(techDef.propReq) && techDef.propReq.length) {
      const mProps = meleeItem ? mergeWeaponPropEntries(meleeItem, getModEffects(this.actor, meleeItem)) : [];
      const okProp = mProps.some(p => techDef.propReq.includes(p.key))
        || (techDef.propReq.includes("powerField") && bloodDancer(this.actor, meleeItem));
      if (!okProp) {
        ui.notifications.warn(`Приём «${techDef.label}» требует оружие со свойством ${techDef.propReq.join(" или ")}.`);
        return;
      }
    }

    // Приём с учётом модифицирующих талантов (Takedown для Оглушить, Grind для Пилы)
    let effTech = techDef;
    if (tech === "stun" && hasActorTalent(this.actor, /Takedown|Сбить с Ног/i)) {
      effTech = { ...techDef, wsBonus: 0, forceHead: false, chatNote: `${techDef.chatNote} · Талант Takedown (без штрафа −20 и привязки к голове)` };
    } else if (tech === "saw" && hasActorTalent(this.actor, /\bGrind\b|Перемолоть/i)) {
      effTech = { ...techDef, sbHalf: false, chatNote: "⚡ Полный S.b (талант Grind); игнорирует щиты-купола" };
    }

    if (tech === "knockdown" || tech === "feint" || tech === "press" || tech === "disarm") {
      _showContestDialog(this.actor, effTech, meleeItem);
    } else if (meleeItem) {
      this._showAttackDialogWithTechnique(meleeItem, effTech, stanceDef, tech);
    } else {
      this._showAttackDialogNoWeapon(effTech);
    }
  });
}
