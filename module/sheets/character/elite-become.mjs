// module/sheets/character/elite-become.mjs
// Становление Элитным Архетипом: диалог, выдача преимуществ и откат при смене архетипа.
// Разбор требований вынесен в elite-requirements.mjs, вспомогательные выдачи и разметка — в elite-become-grants.mjs.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { isAeldariBranch } from "../../constants/aeldari-branches.mjs";
import { eliteEmblemPath } from "../../constants/elite-icons.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { esc } from "../../helpers/html.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { inOwnerTurn } from "../../helpers/document-turn.mjs";
import { flushTalentHookQueue } from "../../helpers/talent-queue.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import {
  actorEliteEntries, elitePathPrice, calcEliteXpCost, chosenEliteSlotLimit,
  countEscalatingElites, eliteMultiplier, hasAscensionDiscount, exoditeIgnoresPathReq,
  formatEliteSummary, isPitFighterActor, hasWychDiscount, isWychGladiator, savedWychXp
} from "../../helpers/elites.mjs";
import { grantResolvedEliteGear } from "../../automation/rules/elite-gear.mjs";
import { splitTopLevel } from "./shared.mjs";
import { orOptions, eliteReqRows, eliteCharParts, eliteTalentNames } from "./elite-requirements.mjs";
import {
  NS,
  allowEliteEntry,
  resolveEntryPatronGod,
  FREE_TALENT_ACTUALLY_TRAIT_RE,
  stripEditorialTraitParens,
  eliteTraitGrants,
  grantEliteSkills,
  revokeEliteSkills,
  grantElitePowers,
  buildEliteTraitData,
  buildEliteBecomeDialogHtml
} from "./elite-become-grants.mjs";

export { orOptions, checkToken, eliteReqRows, talentReqRows, eliteCharParts, eliteTalentNames } from "./elite-requirements.mjs";
export { resolveEntryPatronGod, FREE_TALENT_ACTUALLY_TRAIT_RE, stripEditorialTraitParens, eliteTraitGrants } from "./elite-become-grants.mjs";

export class EliteBecomeMixin {
  /** Окно Становления: требования, выборы, флажки — затем выдача. */
  async _becomeElite(entry) {
    await ensureStyle("elite-dialogs");
    const split = (s) => (typeof this._splitTopLevel === "function" ? this._splitTopLevel(s) : splitTopLevel(s));
    const charParts = eliteCharParts(entry.charBonus);
    const traitTokens = split(entry.freeTraits || "");
    const existing = actorEliteEntries(this.actor);
    const alreadyOwned = existing.some(e => e.name === entry.name);
    const prev = this.actor.items.filter(i => i.getFlag(NS, "eliteGrant"));
    const prevNames = [...new Set(prev.map(i => i.getFlag(NS, "eliteGrant")).filter(Boolean))];
    const pathPrice = elitePathPrice(entry, this.actor.system);
    const addIdx = countEscalatingElites(this.actor);
    const addCost = calcEliteXpCost(entry, this.actor, { slotIndex: addIdx });
    const replaceIdx = countEscalatingElites(this.actor, { beforeName: entry.name });
    const savedXp = savedWychXp(this.actor, entry.name);
    const replaceCost = savedXp ?? calcEliteXpCost(entry, this.actor, { slotIndex: alreadyOwned ? replaceIdx : 0 });
    const wychDiscount = hasWychDiscount(this.actor, entry.name);
    const fixedGladiator = isWychGladiator(this.actor, entry.name);
    const isPitGladiator = !fixedGladiator && isPitFighterActor(this.actor) && /^Гладиатор$/i.test(String(entry.name || "").trim());
    const chosenLimit = chosenEliteSlotLimit(this.actor);
    const existingChosen = Array.isArray(this.actor.system?.chosenElites)
      ? this.actor.system.chosenElites.map(n => String(n || "").trim()).filter(Boolean)
      : [];
    const alreadyChosen = existingChosen.some(n => n.toLowerCase() === String(entry.name || "").trim().toLowerCase());
    const ASSASSIN_NAMES = new Set(["Виндикар", "Каллидус", "Эверсор", "Кулексус", "Ванус", "Вененум"]);
    const isTargetAssassin = entry.group === "Официо Ассасинорум" || ASSASSIN_NAMES.has(entry.name);
    const hasExistingAssassin = existing.some(e => ASSASSIN_NAMES.has(e.name));
    const assassinConflict = !alreadyOwned && existing.length > 0 && (isTargetAssassin || hasExistingAssassin);
    const isRiteAscension = hasAscensionDiscount(this.actor, entry.name);
    const useAddByDefault = existing.length > 0 && !alreadyOwned && !assassinConflict;
    const chosenFullInAdd = chosenLimit > 0 && !alreadyChosen && existingChosen.length >= chosenLimit;
    const initialFreezeDisabled = useAddByDefault && chosenFullInAdd;
    const exoPathDiscount = exoditeIgnoresPathReq(this.actor, entry);
    const canBurnFateNow = (Number(this.actor.system.fate?.max) || 0) >= 1;
    const isAelBranch = isAeldariBranch(this.actor.system?.race);
    const entryPatron = resolveEntryPatronGod(entry);
    const needsPatronApply = Boolean(entryPatron) && (
      (!isAelBranch && this.actor.system?.alignment !== "heretic")
      || String(this.actor.system?.patronGod || "").toLowerCase() !== entryPatron.key
    );
    const initialCost = useAddByDefault ? addCost : replaceCost;
    const addMult = fixedGladiator || wychDiscount || isPitGladiator ? 1 : eliteMultiplier(addIdx - Number(isRiteAscension));
    const initialMult = useAddByDefault ? addMult : 1;
    const req = eliteReqRows(entry, this.actor, split, {
      talentNames: await eliteTalentNames(),
      effectiveXpCost: initialCost,
      replace: !useAddByDefault
    });

    const content = buildEliteBecomeDialogHtml({
      actor: this.actor, entry, split, charParts, traitTokens, req,
      existing, alreadyOwned, prev, prevNames, pathPrice,
      addCost, addMult, replaceCost, wychDiscount, fixedGladiator, isPitGladiator,
      chosenLimit, existingChosen, alreadyChosen, assassinConflict, isRiteAscension,
      initialFreezeDisabled, exoPathDiscount, canBurnFateNow, entryPatron, needsPatronApply,
      initialCost, initialMult, savedXp
    });

    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: `Становление: ${entry.name}`, resizable: true },
      classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-elite-become-dlg"],
      position: { width: 640 },
      content,
      render: (_ev, dialog) => {
        const root = dialog?.element;
        if (!root) return;
        const valEl = root.querySelector("[data-eb-price-val]");
        const lblEl = root.querySelector("[data-eb-price-lbl]");
        const updatePricePreview = () => {
          const modeInp = root.querySelector('input[name="mode"]:checked') || root.querySelector('input[name="mode"]');
          const modeVal = modeInp?.value || "replace";
          const freezeInp = root.querySelector('input[name="freezeSlot"]');
          const freezeCard = root.querySelector("[data-eb-freeze-card]");
          if (freezeInp) {
            const blocked = modeVal !== "replace" && chosenFullInAdd;
            freezeInp.disabled = blocked;
            if (blocked) freezeInp.checked = false;
            if (freezeCard) freezeCard.style.opacity = blocked ? ".45" : "";
          }
          const freezeSlot = Boolean(freezeInp && !freezeInp.disabled && freezeInp.checked);
          const burn = root.querySelector('input[name="burnFate"]');
          if (burn) {
            burn.disabled = !canBurnFateNow || !freezeSlot;
            if (burn.disabled) burn.checked = false;
            burn.closest("label").style.opacity = burn.disabled ? ".45" : "";
          }
          const burnFate = Boolean(burn?.checked && !burn.disabled);
          const slotIdx = modeVal === "add" ? addIdx : modeVal === "replaceOne" ? replaceIdx : 0;
          const centuries = root.querySelector('[name="centuries"]')?.value;
          const cost = savedXp ?? calcEliteXpCost(entry, this.actor, { slotIndex: slotIdx, freezeSlot, burnFate, centuries });
          const details = root.querySelector("[data-eb-price-details]");
          if (details) {
            const info = elitePathPrice(entry, this.actor.system, centuries);
            details.textContent = [
              (info.personal ? "По архетипу " : "База ") + info.price + " XP",
              info.steps && (info.masters ? "Путей Воина от Мастера " : "Этапов Пути ") + info.steps,
              info.discount && "Скидка −" + (info.price - info.base) + " XP",
              info.min && "Минимум " + info.min + " XP"
            ].filter(Boolean).join(" · ");
          }
          const mult = (savedXp != null || fixedGladiator || wychDiscount || isPitGladiator || freezeSlot)
            ? 1 : eliteMultiplier(slotIdx - Number(isRiteAscension));
          if (valEl) valEl.textContent = cost ? String(cost) : "ГМ";
          if (lblEl) lblEl.textContent = burnFate ? "Цена (сожж. Судьба)" : (mult > 1 ? `Цена ×${mult}` : "Цена Становления");
        };
        root.querySelector('[name="centuries"]')?.addEventListener("input", updatePricePreview);
        updatePricePreview();
        root.querySelectorAll('input[name="mode"], input[name="freezeSlot"], input[name="burnFate"]').forEach(inp => {
          inp.addEventListener("change", updatePricePreview);
        });
      },
      buttons: [
        { action: "ok", label: "Стать элитой", icon: "fa-solid fa-crown", default: true,
          callback: (_e, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object },
        { action: "name", label: "Только записать", icon: "fa-solid fa-feather-pointed",
          callback: (_e, btn) => ({ ...new foundry.applications.ux.FormDataExtended(btn.form).object, _nameOnly: true }) },
        { action: "cancel", label: "Отмена" }
      ],
      rejectClose: false
    });
    if (!res || res === "cancel") return;
    if (res._nameOnly) {
      const mode = res.mode || "replace";
      if (!allowEliteEntry(this.actor, entry.name, mode)) return;
      if (mode !== "add") await this._revokeElite(mode === "replaceOne" ? entry.name : null);
      return this._setEliteName(entry.name, entry, !!res.xp, mode, { freezeSlot: !!res.freezeSlot, burnFate: !!res.burnFate, applyPatron: !!res.applyPatron, centuries: res.centuries });
    }
    await this._applyElite(entry, res, charParts, traitTokens);
  }

  /** Записать архетип без выдачи (имя + цена в опыт, поддержка мульти-элит ×2^n). */
  async _setEliteName(name, entry, chargeXp = true, mode = "replace", options = {}) {
    return inOwnerTurn(this.actor, "elitePurchase", async () => {
      const { freezeSlot = false, burnFate = false, applyPatron = false, centuries = 0 } = options;
      if (!allowEliteEntry(this.actor, name, mode)) return;
      const existing = actorEliteEntries(this.actor);
      const previous = existing.find(e => e.name.toLowerCase() === name.toLowerCase());
      if (mode === "add" && previous || mode === "replaceOne" && !previous) return;
      const savedXp = mode === "replaceOne" ? savedWychXp(this.actor, name) : undefined;
      const fixedGladiator = isWychGladiator(this.actor, name);
      const chosenLimit = chosenEliteSlotLimit(this.actor);
      const prevChosen = Array.isArray(this.actor.system?.chosenElites)
        ? this.actor.system.chosenElites.map(n => String(n || "").trim()).filter(Boolean)
        : [];
      const baseChosen = mode === "replace" ? [] : prevChosen;
      const normName = String(name || "").trim();
      const alreadyInChosen = Boolean(normName) && baseChosen.some(n => n.toLowerCase() === normName.toLowerCase());
      const effFreezeSlot = Boolean(freezeSlot) && !fixedGladiator && savedXp == null && chosenLimit > 0 && (alreadyInChosen || baseChosen.length < chosenLimit);
      if (freezeSlot && !effFreezeSlot && !fixedGladiator && savedXp == null) {
        ui.notifications?.warn?.(`Лимит избранных элитных архетипов исчерпан (${baseChosen.length}/${chosenLimit}) — фиксация ×1 не применена.`);
      }
      const nextChosen = (effFreezeSlot && normName && !alreadyInChosen)
        ? [...baseChosen, normName]
        : baseChosen;
      const curFateMax = Number(this.actor.system?.fate?.max) || 0;
      const canBurnFate = chargeXp && effFreezeSlot && Boolean(burnFate) && !!this.actor.system?.fate && curFateMax >= 1;
      if (burnFate && !canBurnFate) {
        ui.notifications?.warn?.("Сжигание Судьбы требует доступного очка и покупки избранного архетипа за XP.");
      }
      const costOpts = { freezeSlot: effFreezeSlot, burnFate: canBurnFate, centuries };
      let nextList;
      if (mode === "add") {
        const slotIdx = countEscalatingElites(this.actor);
        const xp = chargeXp ? calcEliteXpCost(entry, this.actor, { slotIndex: slotIdx, ...costOpts }) : 0;
        nextList = [...existing, { name, xp, order: existing.length }];
      } else if (mode === "replaceOne") {
        const slotIdx = countEscalatingElites(this.actor, { beforeName: name });
        const xp = savedXp ?? (chargeXp ? calcEliteXpCost(entry, this.actor, { slotIndex: slotIdx, ...costOpts }) : previous.xp);
        nextList = existing.map(e => e === previous ? { ...e, name, xp } : e);
      } else {
        const xp = chargeXp ? calcEliteXpCost(entry, this.actor, { slotIndex: 0, ...costOpts }) : 0;
        nextList = name ? [{ name, xp, order: 0 }] : [];
      }
      const totalXp = nextList.reduce((s, e) => s + (Number(e.xp) || 0), 0);
      const upd = {
        "system.eliteArchetypes": nextList,
        "system.eliteArchetype": formatEliteSummary(nextList),
        "system.experience.spentElite": totalXp
      };
      if (chargeXp && mode !== "replaceOne" && nextList.at(-1)?.xp > 0 && hasWychDiscount(this.actor, name)) {
        upd[`flags.${NS}.wychDiscountUsed`] = name;
      }
      if (chosenLimit > 0 || prevChosen.length > 0) {
        upd["system.chosenElites"] = nextChosen;
      }
      if (canBurnFate) {
        const nextBurned = (Number(this.actor.system.fate.burned) || 0) + 1;
        const nextMax = Math.max(0, curFateMax - 1);
        upd["system.fate.burned"] = nextBurned;
        upd["system.fate.value"] = Math.max(0, Math.min(Number(this.actor.system.fate.value) || 0, nextMax));
      }
      const isAelBranch = isAeldariBranch(this.actor.system?.race);
      let appliedPatron = "";
      if (applyPatron) {
        const entryPatron = resolveEntryPatronGod(entry);
        if (entryPatron) {
          if (!isAelBranch) upd["system.alignment"] = "heretic";
          else if (this.actor.system?.alignment) upd["system.alignment"] = "";
          upd["system.patronGod"] = entryPatron.key;
          appliedPatron = entryPatron.label;
        }
      }
      const nextAlignment = upd["system.alignment"] ?? this.actor.system?.alignment;
      if (
        !isAelBranch
        && nextAlignment !== "heretic"
        && nextList.some(e => /^Благословл[её]нный$/i.test(e.name))
        && (Number(this.actor.system?.faithPoints?.value) || 0) <= 0
      ) {
        upd["system.faithPoints.value"] = Math.max(3, Number(this.actor.system?.faithPoints?.max) || 3);
      }
      await this.actor.update(upd);
      return { burnedFate: canBurnFate, appliedPatron };
    });
  }

  /** Снять всё (или только указанный архетип), что выдал прежний архетип, и откатить Раны/Порчу. */
  async _revokeElite(onlyName = null) {
    const allGranted = this.actor.items.filter(i => i.getFlag(NS, "eliteGrant"));
    const items = onlyName ? allGranted.filter(i => i.getFlag(NS, "eliteGrant") === onlyName) : allGranted;
    if (!items.length) return;
    const markers = items.filter(i => i.getFlag(NS, "eliteMarker"));
    const mk = markers.reduce((acc, m) => {
      const d = m.getFlag(NS, "eliteMarker") || {};
      acc.skills.push(...(d.skills ?? []));
      acc.xpBonus += Number(d.xpBonus) || 0;
      acc.wounds    += Number(d.wounds)    || 0;
      acc.cor       += Number(d.cor)       || 0;
      acc.ins       += Number(d.ins)       || 0;
      acc.psyRating += Number(d.psyRating) || 0;
      return acc;
    }, { wounds: 0, cor: 0, ins: 0, psyRating: 0, xpBonus: 0, skills: [] });
    await this.actor.deleteEmbeddedDocuments("Item", items.map(i => i.id));
    await flushTalentHookQueue(this.actor);
    const s = this.actor.system;
    const upd = {};
    revokeEliteSkills(s, mk.skills, upd);
    if (mk.xpBonus) upd["system.experience.total"] = Math.max(0, Number(s.experience?.total || 0) - mk.xpBonus);
    if (mk.wounds) {
      const baseMax = Number(this.actor._source?.system?.wounds?.max ?? s.wounds?.max) || 0;
      const nextBase = Math.max(0, baseMax - mk.wounds);
      const derivedMax = nextBase + (Number(s.woundsBonusTotal) || 0);
      upd["system.wounds.max"] = nextBase;
      upd["system.wounds.value"] = Math.max(0, Math.min(s.wounds?.value || 0, derivedMax));
    }
    if (mk.cor) upd["system.corruption.value"] = Math.max(0, (s.corruption?.value || 0) - mk.cor);
    if (mk.ins) upd["system.insanity.value"] = Math.max(0, (s.insanity?.value || 0) - mk.ins);
    if (mk.psyRating) {
      const basePR = Number(this.actor._source?.system?.psyker?.rating ?? s.psyker?.rating) || 0;
      upd["system.psyker.rating"] = Math.max(0, basePR - mk.psyRating);
    }
    if (Object.keys(upd).length) await this.actor.update(upd);
    return mk;
  }

  async _applyElite(entry, form, charParts, traitTokens) {
    const mode = form.mode || "replace";
    if (!allowEliteEntry(this.actor, entry.name, mode)) return;
    if (mode === "add" && actorEliteEntries(this.actor).some(e => e.name === entry.name)) return;
    const priorWounds = Number(this.actor.system.wounds?.value) || 0;
    const prior = mode === "add" ? null : await this._revokeElite(mode === "replaceOne" ? entry.name : null);
    const flag = { [NS]: { eliteGrant: entry.name } };
    const log = [];
    if (form.grant) {
      const valueBonuses = [];
      let wounds = 0, cor = 0, ins = 0;
      for (const [i, p] of charParts.entries()) {
        if (p.kind === "char") {
          const stat = p.stats.length === 1 ? p.stats[0] : (form[`char-${i}`] || p.stats[0]);
          valueBonuses.push({ stat, value: p.sign * p.amount });
          log.push(`${CHARACTERISTICS[stat]?.abbr || stat} ${p.sign > 0 ? "+" : "−"}${p.amount}`);
        } else if (p.kind === "wounds") {
          wounds += p.sign * p.amount;
          log.push(`Раны ${p.sign > 0 ? "+" : "−"}${p.amount}`);
        } else if (p.kind === "cor") {
          const r = /d/.test(p.amount) ? (await new Roll(p.amount).evaluate()).total : Number(p.amount);
          cor += p.sign * r;
          log.push(`Порча ${p.sign > 0 ? "+" : "−"}${r}${/d/.test(p.amount) ? ` (${p.amount})` : ""}`);
        } else if (p.kind === "ins") {
          const r = /d/.test(p.amount) ? (await new Roll(p.amount).evaluate()).total : Number(p.amount);
          ins += p.sign * r;
          log.push(`Безумие ${p.sign > 0 ? "+" : "−"}${r}${/d/.test(p.amount) ? ` (${p.amount})` : ""}`);
        }
      }
      const s = this.actor.system;
      const upd = {};
      if (wounds) {
        const baseMax = Number(this.actor._source?.system?.wounds?.max ?? s.wounds?.max) || 0;
        upd["system.wounds.max"] = Math.max(0, baseMax + wounds);
        const value = mode === "replaceOne" ? priorWounds - (prior?.wounds || 0) : (s.wounds?.value || 0);
        upd["system.wounds.value"] = Math.max(0, value + wounds);
      }
      if (cor) upd["system.corruption.value"] = Math.max(0, (s.corruption?.value || 0) + cor);
      if (ins) upd["system.insanity.value"] = Math.max(0, (s.insanity?.value || 0) + ins);
      if (Object.keys(upd).length) await this.actor.update(upd);

      const marker = {
        name: `Элитный архетип: ${entry.name}`,
        type: "trait",
        img: eliteEmblemPath(entry),
        system: {
          benefit: [entry.charBonus && `Характеристики: ${entry.charBonus}`, entry.gear && `Снаряжение: ${entry.gear}`, entry.note].filter(Boolean).join(". "),
          source: "Элитный архетип",
          effects: { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0, charValueBonuses: valueBonuses }
        },
        flags: { [NS]: { eliteGrant: entry.name, eliteMarker: { wounds, cor, ins } } }
      };

      const traitDocs = await packDocs("warhammer-dbc.traits").catch(() => []);
      const ownTraitsData = eliteTraitGrants(entry, traitDocs);

      // Отделяем трейты, ошибочно указанные в freeTalents (напр. Мастер Казней: Fanatic, Unnatural Senses, Warp Sight).
      const extraTraitsFromTalents = [];
      const filteredTalentToks = [];
      if (entry.freeTalents) {
        for (const tok of splitTopLevel(entry.freeTalents)) {
          if (FREE_TALENT_ACTUALLY_TRAIT_RE.test(tok.trim())) extraTraitsFromTalents.push(tok.trim());
          else filteredTalentToks.push(tok);
        }
      }

      const create = [marker, ...ownTraitsData];
      // У Варп-Кузнеца комплект описан собственной чертой, а не в freeTraits.
      const nativeImplants = ownTraitsData.some(d => /^Mechanicum Implants\b/i.test(d.name));
      let grantedMechImplants = nativeImplants && this._grantMechanicusImplants
        ? await this._grantMechanicusImplants(entry.name) : 0;
      for (const [i, raw] of traitTokens.entries()) {
        const tok = /\s+или\s+/i.test(raw) ? (form[`trait-${i}`] || orOptions(raw)[0]) : raw;
        if (/^Mechanicum\s+Implants\b/i.test(stripEditorialTraitParens(tok).text)) {
          if (typeof this._grantMechanicusImplants === "function") {
            grantedMechImplants += await this._grantMechanicusImplants();
          }
          continue;
        }
        create.push(this._eliteTraitData(tok, traitDocs, flag));
      }
      for (const extraT of extraTraitsFromTalents) {
        create.push(this._eliteTraitData(extraT, traitDocs, flag));
      }
      const createdBase = await this.actor.createEmbeddedDocuments("Item", create);
      const markerDoc = createdBase?.find?.(i => i.getFlag?.(NS, "eliteMarker")) || null;
      log.push(`трейты: ${create.length - 1}`);
      if (grantedMechImplants) log.push(`импланты Механикум: ${grantedMechImplants}`);

      if (filteredTalentToks.length) {
        const prBefore = Number(this.actor._source?.system?.psyker?.rating ?? this.actor.system?.psyker?.rating) || 0;
        const before = new Set(this.actor.items.map(i => i.id));
        await this._applyStartingTalents([filteredTalentToks.join(", ")], `Элитный архетип: ${entry.name}`, null, { stackOnExisting: true, eliteMarker: markerDoc });
        await flushTalentHookQueue(this.actor);
        const added = this.actor.items.filter(i => i.type === "talent" && !before.has(i.id));
        if (added.length) {
          await this.actor.updateEmbeddedDocuments("Item", added.map(i => ({
            _id: i.id, "system.granted": true, "system.cost": 0, [`flags.${NS}.eliteGrant`]: entry.name
          })));
        }
        log.push(`таланты: ${added.length}`);
        const addedPsy = added.filter(i => /^Psy Rating\b/i.test(String(i.name || "").split("/")[0].trim())).length;
        if (addedPsy > 0) {
          const prAfter = Number(this.actor._source?.system?.psyker?.rating ?? this.actor.system?.psyker?.rating) || 0;
          let finalPR = prAfter;
          // Фоллбэк (если хук createItem не сработал — напр. в headless-тесте без Hooks): поднимаем бPR напрямую и пишем в маркер.
          if (prAfter === prBefore) {
            finalPR = prBefore + addedPsy;
            await this.actor.update({ "system.psyker.rating": finalPR, "system.isPsyker": true });
            if (markerDoc?.update) {
              await markerDoc.update({ [`flags.${NS}.eliteMarker.psyRating`]: addedPsy });
            }
          }
          log.push(`бPR +${addedPsy} (PR ${finalPR})`);
        }
      }

      const grantedSkills = await grantEliteSkills(this.actor, entry, markerDoc, mode === "replaceOne" ? prior?.skills : []);
      if (grantedSkills.length) log.push(`навыки: ${grantedSkills.join(", ")}`);
      const grantedPowers = await grantElitePowers(this.actor, entry, flag);
      if (grantedPowers.length) log.push(`силы: ${grantedPowers.join(", ")}`);
    }

    let gearResult = null;
    if (form.grant && form.grantGear && entry.gear) {
      gearResult = await grantResolvedEliteGear(this.actor, entry.gear, { grantFlag: entry.name, postChat: false });
      if (gearResult.matched?.length) log.push(`снаряжение: ${gearResult.matched.length}`);
    }

    const setRes = await this._setEliteName(entry.name, entry, !!form.xp, mode, { freezeSlot: !!form.freezeSlot, burnFate: !!form.burnFate, applyPatron: !!form.applyPatron, centuries: form.centuries });
    if (setRes?.appliedPatron) log.push(`Покровительство: ${setRes.appliedPatron}`);
    const gearLines = [];
    if (entry.gear && form.grant) {
      if (gearResult) {
        if (gearResult.matched.length) {
          gearLines.push(`<div class="roll-threshold" style="font-size:.85em">Выдано автоматически: ${gearResult.matched.map(m => `${esc(m.doc.name)}${m.qty > 1 ? ` ×${m.qty}` : ""}`).join(", ")}</div>`);
        }
        if (gearResult.unmatched.length) {
          gearLines.push(`<div class="roll-threshold" style="font-size:.85em">Снаряжение выдайте вручную: ${gearResult.unmatched.map(u => esc(u.raw)).join(", ")}</div>`);
        }
      } else {
        gearLines.push(`<div class="roll-threshold" style="font-size:.85em">Снаряжение выдайте вручную: ${esc(entry.gear)}</div>`);
      }
    }

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">Становление: ${esc(entry.name)}</div>
        <div class="roll-threshold">${log.length ? esc(log.join(" · ")) : "Архетип записан без выдачи преимуществ."}</div>
        ${form.xp ? `<div class="roll-threshold" style="font-size:.85em">Цена списана в «Потрачено на Элитный Архетип».</div>` : ""}
        ${setRes?.burnedFate ? `<div class="roll-threshold" style="font-size:.85em">Сожжено 1 Очко Судьбы (скидка −1500 XP, мин. 500 XP).</div>` : ""}
        ${gearLines.join("")}</div>`
    }, chatMode()));
  }

  /** Стартовый трейт по строке книги: Unnatural X (+N), Fear (N), Daemonic (N), Natural Armour (N), Machine (N), Flyer (N) — с эффектами. */
  _eliteTraitData(tok, traitDocs, flag) {
    return buildEliteTraitData(this.actor, tok, traitDocs, flag);
  }
}
