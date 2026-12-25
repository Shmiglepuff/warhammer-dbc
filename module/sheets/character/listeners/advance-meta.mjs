// module/sheets/character/listeners/advance-meta.mjs
// Слушатели снаряжения/пикеров, склонностей (с пересчётом цен), стремлений и списка талантов развития.

import {
  charAptitudeSet, resolveTalentAptitudes, specialTalentCostXP, talentCostXP, virtueCatForItem
} from "../../../constants/advancement.mjs";
import { APTITUDES, aptitudeKey } from "../../../constants/characteristics.mjs";
import { cultureCat } from "../../../constants/legions.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../../../constants/skills.mjs";
import { psyRatingTalentCost } from "../../../helpers/toad-rules.mjs";
import { Dialog, cultFxOf, talentGroupOf } from "../shared.mjs";
import { esc } from "../../../helpers/html.mjs";
import { charImpCostFor, loyalAffilFriendly } from "./advance-chars.mjs";
import { skillCumCostFor } from "./advance-skills.mjs";
import { fastLearnerPctFromActor, applyFastLearnerXp } from "../../../constants/fast-learner.mjs";

export function bindAdvanceMeta(html) {
  // ── Снаряжение и импланты ──────────────────────────────────────────────
  html.find(".add-item-btn").click(() => { this._showAddItemDialog(); });
  html.find(".gear-mod-exchange-btn").click(() => { import("../../../apps/gear-mod-exchange.mjs").then(m => m.openGearModExchange(this.actor)); });
  html.find(".rig-open-btn").click(() => { import("../../../apps/rig-manager.mjs").then(m => m.openRigManager(this.actor)); });
  html.find(".craft-workshop-open-btn").click(ev => {
    ev.preventDefault();
    import("../../../apps/craft-workshop.mjs").then(m => m.openCraftWorkshop(this.actor));
  });
  html.find(".wallet-edit-btn").click(ev => {
    ev.preventDefault();
    const key = ev.currentTarget?.dataset?.walletKey || "";
    import("../../../apps/trade/wallet-ui.mjs").then(m => m.openWalletAdjustDialog(this.actor, { preselectKey: key }));
  });
  html.find(".wallet-transfer-btn").click(ev => {
    ev.preventDefault();
    import("../../../apps/trade/wallet-ui.mjs").then(m => m.openWalletTransferDialog(this.actor));
  });
  html.find(".wallet-pocket-btn").click(ev => {
    ev.preventDefault();
    import("../../../apps/trade/wallet-ui.mjs").then(m => m.openPocketSpendDialog(this.actor));
  });
  html.find(".wallet-trade-btn").click(ev => {
    ev.preventDefault();
    import("../../../apps/trade-exchange.mjs").then(m => m.openTradeExchange({ negotiatorId: this.actor.id }));
  });

  html.find(".implant-toggle-install-btn").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return;
    const wasInstalled = Boolean(item.getFlag?.("warhammer-dbc", "installed"));
    if (wasInstalled) {
      await item.unsetFlag("warhammer-dbc", "installed");
      if (item.system?.shield?.status === "active" || item.system?.shield?.equipped) {
        const shPatch = { "system.shield.status": "inactive", "system.shield.equipped": false };
        if (!item.system.shield.isSpecialRating) shPatch["system.shield.currentRating"] = 0;
        await item.update(shPatch);
      }
      ui.notifications?.info(`Имплант извлечён (на складе): ${item.name}`);
    } else {
      const { activateImplant, pickFreeBodySide, planFrameInstallTransition, systemDefForImplant } = await import("../../../apps/surgeon-catalog.mjs");
      const allItems = this.actor.items.contents ?? [...this.actor.items];
      const framePlan = planFrameInstallTransition(allItems, item, { actorRace: this.actor.system?.race });
      for (const w of framePlan.warnings) ui.notifications?.warn(w);
      const sysDef = systemDefForImplant(item);
      const existingSide = item.getFlag?.("warhammer-dbc", "bodySide");
      const side = pickFreeBodySide(allItems, sysDef, existingSide);
      if (sysDef?.sideable && !side) return ui.notifications?.warn("Для импланта нет свободной стороны.");
      const patch = { "flags.warhammer-dbc.installed": true };
      if (side) patch["flags.warhammer-dbc.bodySide"] = side;
      await activateImplant(this.actor, item, patch, framePlan.toExtract);
      ui.notifications?.info(`🔧 Имплант установлен: ${item.name}${side ? (side === "left" ? " (левый)" : " (правый)") : ""}`);
    }
  });

  html.find(".implant-mode-toggle-btn").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return;
    const { implantMech, isImplantToggleActive } = await import("../../../constants/implant-mechanics.mjs");
    const mech = implantMech(item.name, item.system?.category);
    const cur = isImplantToggleActive(item, mech);
    await item.setFlag("warhammer-dbc", "techActive", !cur);
    ui.notifications?.info(`${item.name}: ${mech?.toggle?.label || "режим"} — ${!cur ? "ВКЛ" : "ВЫКЛ"}`);
  });

  // Пикеры Черт / Талантов / Снаряжения / Мутаций / Даров Богов.
  html.find(".trait-add-btn").on("click", ev => { ev.preventDefault(); this._openItemPicker("trait"); });
  html.find(".trait-add-btn").on("contextmenu", async ev => {
    ev.preventDefault();
    const item = await Item.create({ name: "Новая черта", type: "trait" }, { parent: this.actor });
    item?.sheet?.render(true);
  });
  html.find(".talent-add-btn").on("click", ev => { ev.preventDefault(); this._openItemPicker("talent"); });
  html.find(".talent-add-btn").on("contextmenu", async ev => {
    ev.preventDefault();
    const item = await Item.create({ name: "Новый талант", type: "talent" }, { parent: this.actor });
    item?.sheet?.render(true);
  });

  html.find(".gear-lib-btn").click(ev => { ev.preventDefault(); this._openGearPicker(); });

  html.find(".mutation-add-btn").click(async ev => {
    ev.preventDefault();
    if (ev.shiftKey) {
      const item = await Item.create({ name: "Новая мутация", type: "mutation" }, { parent: this.actor });
      return item?.sheet?.render(true);
    }
    this._openMutationPicker("common");
  });
  html.find(".godgift-add-btn").click(ev => {
    ev.preventDefault();
    this._openMutationPicker("gift");
  });
  html.find(".mutation-roll-btn").click(async ev => {
    ev.preventDefault();
    await this._rollMutation();
  });
  html.find(".godgift-roll-btn").click(async ev => {
    ev.preventDefault();
    await this._rollGodGift();
  });

  // ── Склонности персонажа (Развитие) ────────────────────────────────────
  const getAptitudes = () => {
    const v = this.actor.system.aptitudes;
    if (Array.isArray(v)) return [...v];
    if (v && typeof v === "object") return Object.values(v);
    return [];
  };
  const recalcAptCosts = async () => {
    const upd = {};
    for (const [k, c] of Object.entries(this.actor.system.characteristics || {}))
      if (c?.improvement && c.improvement !== "none")
        upd[`system.characteristics.${k}.cost`] = charImpCostFor(this.actor, k, c.improvement, c.grantedImp || "none");
    for (const [k, s] of Object.entries(this.actor.system.skills || {}))
      if (s?.rank && s.rank !== "untrained")
        upd[`system.skills.${k}.cost`] = skillCumCostFor(this.actor, SKILLS_DEF[k], s.rank, null, s.grantedRank || "untrained", { skill: k });
    for (const [gk, arr2] of Object.entries(this.actor.system.groupSkills || {})) {
      if (!Array.isArray(arr2) || !arr2.length) continue;
      const def = GROUP_SKILLS_DEF[gk];
      const nw = arr2.map(e => ({
        ...e,
        cost: (e?.rank && e.rank !== "untrained")
          ? skillCumCostFor(this.actor, def, e.rank, e.char, e.grantedRank || "untrained", { group: gk, specialty: e.specialty || "", spec: e.specialty || "" })
          : (e.cost || 0)
      }));
      upd[`system.groupSkills.${gk}`] = nw;
    }
    if (Object.keys(upd).length) await this.actor.update(upd);
    const apts = charAptitudeSet(this.actor.system.aptitudes);
    const defs = { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF };
    const talUpd = this.actor.items
      .filter(it => it.type === "talent" && it.system?.purchased && psyRatingTalentCost(this.actor, it.name) == null)
      .map(it => {
        const a = it.system.aptSource
          ? resolveTalentAptitudes(it.name, it.system.aptitudes || [], it.system.aptSource, defs)
          : (it.system.aptitudes || []);
        const branch = talentGroupOf(it.name);
        const cultCat = cultureCat("talent", it.name, branch, cultFxOf(this.actor))
          || (loyalAffilFriendly(this.actor, it.name) ? "ally" : null)
          || virtueCatForItem(this.actor, it.system.god || it.system.virtue);
        const talOpts = { branch, name: it.name, alwaysHostile: !!it.system?.alwaysHostile, tier: it.system?.tier };
        const cost = specialTalentCostXP(this.actor, it.name, it)
          ?? talentCostXP(it.system.tier, a, apts, cultCat, this.actor, it.system.god || it.system.virtue, talOpts);
        return { _id: it.id, "system.cost": cost };
      });
    if (talUpd.length) await this.actor.updateEmbeddedDocuments("Item", talUpd);
  };

  html.find(".apt-char-add-btn").click(async ev => {
    ev.preventDefault();
    const arr = [...new Set(getAptitudes().map(x => aptitudeKey(x)).filter(k => k && k !== "general"))];
    if (arr.length >= 8) {
      return ui.notifications.warn("У персонажа может быть не больше 8 склонностей (плюс «Общее» 9-й).");
    }
    const used = new Set(arr);
    const free = Object.keys(APTITUDES).find(k => k !== "general" && !used.has(k));
    if (!free) return;
    arr.push(free);
    await this.actor.update({ "system.aptitudes": arr });
    await recalcAptCosts();
  });

  html.find(".apt-char-remove").click(async ev => {
    ev.preventDefault();
    const idx = parseInt(ev.currentTarget.dataset.index);
    const arr = getAptitudes();
    arr.splice(idx, 1);
    await this.actor.update({ "system.aptitudes": arr });
    await recalcAptCosts();
  });

  html.find(".apt-char-select").on("change", async ev => {
    ev.stopPropagation();
    const changed = ev.currentTarget;
    const raw = [];
    html.find(".apt-char-select").each((_, el) => raw.push(aptitudeKey(el.value) || el.value));
    const seen = new Set();
    const clean = [];
    let dup = false;
    for (const k of raw) {
      if (!k || k === "general") continue;
      if (seen.has(k)) { dup = true; continue; }
      seen.add(k);
      clean.push(k);
    }
    if (dup) {
      ui.notifications.warn(`Склонность «${APTITUDES[changed.value] || changed.value}» уже выбрана.`);
      return this.render();
    }
    await this.actor.update({ "system.aptitudes": clean.slice(0, 8) });
    await recalcAptCosts();
  });

  // ── Стремления (стр. 22) ───────────────────────────────────────────────
  const getAspir = () => {
    const v = this.actor.system.aspirations;
    return Array.isArray(v) ? foundry.utils.deepClone(v) : [];
  };
  html.find(".aspir-add-btn").click(async ev => {
    ev.preventDefault();
    const arr = getAspir();
    if (arr.length >= 3) return ui.notifications.warn("Стремлений можно взять не больше 3.");
    arr.push({ id: "" });
    await this.actor.update({ "system.aspirations": arr });
  });
  html.find(".aspir-remove").click(async ev => {
    ev.preventDefault();
    const arr = getAspir(); arr.splice(parseInt(ev.currentTarget.dataset.index), 1);
    await this.actor.update({ "system.aspirations": arr });
  });
  html.find(".aspir-select").on("change", async ev => {
    ev.stopPropagation();
    const i = parseInt(ev.currentTarget.dataset.index);
    const arr = getAspir(); if (!arr[i]) return;
    arr[i] = (ev.currentTarget.value === "__custom__")
      ? { custom: true, name: "", mods: "", desc: "" }
      : { id: ev.currentTarget.value };
    await this.actor.update({ "system.aspirations": arr });
  });
  html.find(".aspir-custom-name, .aspir-custom-mods").on("change", async ev => {
    ev.stopPropagation();
    const i = parseInt(ev.currentTarget.dataset.index);
    const arr = getAspir(); if (!arr[i]) return;
    arr[i].custom = true;
    if (ev.currentTarget.classList.contains("aspir-custom-name")) arr[i].name = ev.currentTarget.value;
    else arr[i].mods = ev.currentTarget.value;
    await this.actor.update({ "system.aspirations": arr });
  });

  // ── Таланты в Развитии (название + цена) ───────────────────────────────
  const getAdvTalents = () => {
    const v = this.actor.system.advanceTalents;
    if (Array.isArray(v)) return foundry.utils.deepClone(v);
    if (v && typeof v === "object") return Object.values(v);
    return [];
  };
  html.find(".advtal-add-btn").click(async ev => {
    ev.preventDefault();
    const arr = getAdvTalents();
    arr.push({ name: "", cost: 0 });
    await this.actor.update({ "system.advanceTalents": arr });
  });
  html.find(".advtal-remove").click(async ev => {
    ev.preventDefault();
    const idx = parseInt(ev.currentTarget.dataset.index);
    const arr = getAdvTalents();
    arr.splice(idx, 1);
    await this.actor.update({ "system.advanceTalents": arr });
  });
  html.find(".advtal-item-remove").click(async ev => {
    ev.preventDefault();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const ok = await Dialog.confirm({
      title: "Удалить талант",
      content: `<p>Удалить <b>${esc(item.name)}</b> с листа? Потраченный опыт (${parseInt(item.system?.cost) || 0}) вернётся.</p>`
    });
    if (ok) await item.delete();
  });
  html.find(".advtal-input").on("change", async ev => {
    ev.stopPropagation();
    const arr = [];
    html.find(".advtal-input").each((_, el) => {
      const i = parseInt(el.dataset.index);
      if (!arr[i]) arr[i] = { name: "", cost: 0 };
      if (el.dataset.field === "cost") arr[i].cost = parseInt(el.value) || 0;
      else                             arr[i].name = el.value;
    });
    await this.actor.update({ "system.advanceTalents": arr });
  });

  // ── Умный планировщик развития (XP & Build Advisor) ───────────────────────
  html.find(".xp-advisor-btn").click(ev => {
    ev.preventDefault();
    globalThis.game?.warhammerDBC?.openXpAdvisor?.(this.actor);
  });

  // ── Начисление опыта за сессию с автоматическим учётом Fast Learner (X)% ─
  html.find(".xp-grant-btn").click(async ev => {
    ev.preventDefault();
    const actor = this.actor;
    const flPct = fastLearnerPctFromActor(actor);
    const flSign = flPct > 0 ? `+${flPct}%` : `${flPct}%`;
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (!DialogV2) return;
    const content = `<div class="wh-xp-grant-dlg">
      <label class="wh-xp-grant-fld">
        <span>Базовый опыт за сессию / награду (XP):</span>
        <input type="number" name="baseXp" class="wh-xp-grant-in" value="300" step="50" autofocus/>
      </label>
      ${flPct !== 0
        ? `<label class="wh-xp-grant-chk"><input type="checkbox" name="applyFl" class="wh-xp-grant-fl" checked/><span>Учитывать <b>Fast Learner (${flSign})</b></span></label>`
        : `<p class="hint">Трейт Fast Learner не активен — начисляется точная сумма.</p>`}
      <div class="wh-xp-grant-prev"></div>
    </div>`;
    const calcPreview = (baseVal, useFl) => {
      const c = applyFastLearnerXp(baseVal, useFl ? flPct : 0);
      if (c.bonus !== 0) {
        return `Итого к начислению: ${c.total >= 0 ? "+" : ""}${c.total} XP (база ${c.base}, Fast Learner ${c.bonus > 0 ? "+" : ""}${c.bonus})`;
      }
      return `Итого к начислению: ${c.total >= 0 ? "+" : ""}${c.total} XP`;
    };
    const res = await DialogV2.prompt({
      classes: ["warhammer-dbc", "wh-cog", "wh-holo"],
      window: { title: `Начислить опыт · ${actor.name}`, icon: "fa-solid fa-star" },
      content,
      render: (_e, dlg) => {
        const root = dlg?.element ?? dlg;
        const inp = root?.querySelector(".wh-xp-grant-in");
        const chk = root?.querySelector(".wh-xp-grant-fl");
        const prev = root?.querySelector(".wh-xp-grant-prev");
        const sync = () => {
          if (!prev) return;
          prev.textContent = calcPreview(Number(inp?.value) || 0, chk ? chk.checked : false);
        };
        inp?.addEventListener("input", sync);
        chk?.addEventListener("change", sync);
        sync();
      },
      ok: {
        label: "Начислить",
        icon: "fa-solid fa-check",
        callback: (_e, btn) => ({
          base: Number(btn.form?.elements?.baseXp?.value) || 0,
          useFl: btn.form?.elements?.applyFl ? !!btn.form.elements.applyFl.checked : false
        })
      },
      rejectClose: false
    }).catch(() => null);
    if (!res || !res.base) return;
    const calc = applyFastLearnerXp(res.base, res.useFl ? flPct : 0);
    const curTotal = Number(actor.system?.experience?.total) || 0;
    const nextTotal = Math.max(0, curTotal + calc.total);
    await actor.update({ "system.experience.total": nextTotal });
    const flInfo = calc.bonus !== 0 ? ` (база ${calc.base}, Fast Learner ${flSign}: ${calc.bonus > 0 ? "+" : ""}${calc.bonus})` : "";
    ui.notifications?.info(`${actor.name}: начислено ${calc.total >= 0 ? "+" : ""}${calc.total} XP${flInfo}. Всего: ${nextTotal} XP.`);
  });
}
