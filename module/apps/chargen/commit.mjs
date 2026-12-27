// module/apps/chargen/commit.mjs
// Финализация мастера создания персонажа: сбор итогового payload и запись в реестр через sheet._applyCreation().

import { watchRegistration } from "./rollback.mjs";
import { isDivinationsEnabled } from "../../helpers/houserules.mjs";
import { isAeldariBranch } from "../../constants/aeldari-chargen.mjs";
import { isNecronRace } from "../../constants/necrons/chargen.mjs";
import { walksPaths } from "./constants.mjs";

export class CharGenCommitMixin {
  async _create() {
    if (this._busy || this._firstBlocked() >= 0) return;
    this._busy = true;
    const S = this.S;
    const file = this.element?.querySelector(".cg-file");
    file?.classList.add("stamping");
    let journal;
    try {
      await this._prepareTraining();
      await this._preparePsyPowers();
      await this._prepareTechPowers();
      const { skillPicks, talentPicks } = this._trainingPicks();
      await this._prepareGear();
      const upd = {};
      if (S.name && S.name !== this.actor.name) upd.name = S.name;
      if (S.img && S.img !== this.actor.img) upd.img = S.img;
      const nextVirtue = this._needsVirtue() ? (S.virtue || "") : "";
      if (nextVirtue !== (this.actor.system.virtue || "")) upd["system.virtue"] = nextVirtue;
      journal = watchRegistration(this.actor);
      if (Object.keys(upd).length) await this.actor.update(upd);
      const gearLibraryPicks = new Map((this._gearPlan?.requests || [])
        .map(req => {
          const exN = Number(S.gearExchanges?.[req.index]) || 0;
          const effQty = Math.max(0, req.qty - exN);
          const refs = (S.gearRefs[req.index] || []).slice(0, effQty);
          return refs.length ? [req.index, { refs, qty: effQty, quality: req.quality, qualities: req.qualities, tierQualities: req.tierQualities }] : null;
        })
        .filter(Boolean));
      const aspirAllowed = (isAeldariBranch(S.raceKey) || isNecronRace(S.raceKey))
        ? Boolean(S.aelAspirationsEnabled)
        : Boolean(this._aspirationsAllowed?.());
      const aspirList = aspirAllowed
        ? (S.aspirations || []).filter(p => p?.id).map(p => {
            const out = { id: p.id };
            if (p.choice) out.choice = p.choice;
            if (p.up) out.up = p.up;
            if (Array.isArray(p.down) && p.down.some(Boolean)) out.down = p.down.filter(Boolean);
            return out;
          })
        : [];
      const aeldariOrigin = isAeldariBranch(S.raceKey) ? {
        world: S.aelWorld || "",
        band: S.aelBand || "",
        bandNoStats: !!S.aelBandNoStats,
        solarFlareBrother: S.solarFlareBrother || "",
        drukhariDistrict: S.drukhariDistrict || "",
        drukhariFaction: S.drukhariFaction || "",
        factionId: S.drukhariFaction || "",
        drukhariFactionNoStats: !!S.drukhariFactionNoStats,
        drukhariDropImmortality: !!S.drukhariDropImmortality,
        harlequinMasque: S.harlequinMasque || "",
        harlequinRoleMask: S.harlequinRoleMask || "",
        exoditeWorld: S.exoditeWorld || "standard",
        exoditeWorldName: String(S.exoditeWorldName || "").trim(),
        ynnariRevenant: !!S.ynnariRevenant,
        psyAwakening: !!S.psyAwakening,
        aelOriginPicks: { ...(S.aelOriginPicks || {}) },
        archCharPicks: { ...(S.archCharPicks || {}) },
        subCharPicks: { ...(S.subCharPicks || {}) },
        wrackTraitUpgrade: S.subKey === "wrack" ? (S.wrackTraitUpgrade || "") : ""
      } : null;
      const necronOrigin = isNecronRace(S.raceKey) ? {
        dynasty: S.necronDynasty || "sautekh",
        subraceId: S.necronSubrace || "standard",
        destroyerChassis: S.necronDestroyerChassis || "lokhust",
        echoId: S.necronEcho || "none",
        necronMaynarkhCurse: S.necronMaynarkhCurse || "destroyer",
        quirkId: S.necronQuirk || "",
        principleId: S.necronPrinciple || "",
        cryptekDiscipline: S.necronDiscipline || "technomancy",
        startingXp: Math.max(0, Number(S.xpStart) || 3000),
        pointBuyMode: S.charMode === "pointbuy"
      } : null;
      const divSel = isDivinationsEnabled() && S.divination?.id ? this._divinationSelected?.() : null;
      const divPayload = divSel?.entry ? {
        id: S.divination.id,
        roll: Number(S.divination.roll) || 0,
        name: divSel.entry.name,
        text: divSel.summaryText,
        autoApply: S.divination.autoApply !== false,
        fx: this._divinationFx?.()
      } : null;
      const hwSel = this._homeworldSelected?.();
      const hwPayload = hwSel?.entry ? {
        key: hwSel.entry.key,
        name: hwSel.entry.name,
        text: hwSel.summaryText,
        autoApply: S.homeworld?.autoApply !== false,
        fx: this._homeworldFx?.()
      } : null;
      await this.sheet._applyCreation({
        raceKey: S.raceKey, subraceKey: S.subKey,
        alignment: (isAeldariBranch(S.raceKey) || isNecronRace(S.raceKey)) ? "" : (this._noAlign() ? (S.raceKey === "sslyth" ? "renegade" : "") : S.align),
        startingXp: Math.max(0, Number(S.xpStart) || 0),
        paths: walksPaths(S)
          ? S.paths.map(p => ({ ...p, active: Boolean(S.activePathKey && S.activePathKey === p.key) }))
          : null,
        activePathKey: walksPaths(S) ? (S.activePathKey || "") : undefined,
        aeldariOrigin,
        necronOrigin,
        archCharPicks: { ...(S.archCharPicks || {}) },
        subCharPicks: { ...(S.subCharPicks || {}) },
        archKey: S.archKey, ynnariPast: S.ynnariPast, harlequinPast: S.harlequinPast,
        navigatorHouse: this.navigatorHouse ? { key: this.navigatorHouse.key, mutationKey: S.navigatorMutation } : null,
        spliceAdaptations: S.raceKey === "splice"
          ? { base: { ...(S.spliceBase || {}) }, extras: [...(S.spliceExtras || [])], unnatural: S.spliceUnnatural || "" }
          : null,
        charMode: S.charMode === "pointbuy" ? "pointbuy" : "roll",
        charRolls: this._rollVals(),
        charShifts: this._validCharShifts(),
        aptitudes: [...(S.aptitudes || [])],
        aspirations: aspirAllowed
          ? { list: aspirList, autoApply: S.aspirAutoApply !== false, fx: this._aspirationFx?.() }
          : null,
        divination: divPayload,
        homeworld: hwPayload,
        faith: this._faithEligible()
          ? {
              key: this._hasFaithTradition?.() !== false ? (S.faith || "") : "",
              patronSaint: this._hasFaithTradition?.() !== false ? String(S.patronSaint || "").trim() : "",
              prayers: this._hasFaithTradition?.() !== false ? [...(S.prayers || [])] : [],
              miracle: this._startingMiracle?.() ? (S.miracle || "") : ""
            }
          : null,
        geneSeed: S.raceKey === "astartes" ? { legion: S.legion, chapter: S.chapter, cultureLegion: S.cultLegion, cultureChapter: S.cultChapter, nlOrigin: this._nlState().any ? S.nlOrigin : "" } : null,
        gearPicks: [...S.gearPicks], gearLibraryPicks, skillPicks, talentPicks,
        freeTalentPicks: this._freeTalentPicksFlat(),
        psychicPicks: [...S.psyPicks], techPicks: [...(S.techPicks || [])],
        infValue: this._infValue(), gearPointPicks: S.gp.map(c => ({ ref: c.ref, quality: c.quality })),
        gearUpgrades: [...(S.gearUpgrades || [])],
        gearExchanges: { ...(S.gearExchanges || {}) },
        scopedGp: (() => {
          const poolMap = new Map((this._scopedGpPools?.() || []).map(p => [p.id, p]));
          return Object.fromEntries(Object.entries(S.scopedGp || {}).map(([k, v]) => {
            const pool = poolMap.get(k);
            return [k, Array.isArray(v) ? v.map(c => ({
              ref: c.ref,
              quality: c.quality || "common",
              maxRarity: pool?.maxRarity ?? c.maxRarity ?? 4,
              scopedFilter: pool?.filter || pool?.scopedFilter || c.scopedFilter || ""
            })) : []];
          }));
        })(),
        eldanarFriendlyChars: S.subKey === "eldanar" ? [...(S.eldanarFriendlyChars || [])] : [],
        eldanarFriendlySkills: S.subKey === "eldanar" ? [...(S.eldanarFriendlySkills || [])] : [],
        fateRollValue: S.fateRollValue != null ? Number(S.fateRollValue) : null,
        archCorRollValue: S.archCorRollVal > 0 ? Number(S.archCorRollVal) : null,
        halfEldarChoices: (S.raceKey === "halfEldar" && S.subKey !== "grayman")
          ? {
              unnaturalMode: S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2",
              unnaturalStats: [...(S.halfEldarUnnaturalStats || [])],
              psykerClass: S.halfEldarPsyker || "none"
            }
          : null,
        loyal: S.align === "loyalist" && !this._noAlign() ? (() => {
          const isRegiment = this._affilKind() === "regiment" && !!S.loyAffil;
          // Книга Трона Revised (стр. 207, 213): Полк Астра Милитарум замещает Происхождение (не складывается!).
          const baseMods = isRegiment ? {} : { ...this._loyalOriginMods() };
          const mods = Object.entries(this._affilMods()).reduce((m, [k, v]) => ({ ...m, [k]: (m[k] || 0) + v }), baseMods);
          return {
            mindset: S.loyMindset,
            origin: (!isRegiment && this._loyalOriginAllowed()) ? S.loyOrigin : "",
            mods,
            affil: this._affilKind() && S.loyAffil ? { kind: this._affilKind(), name: S.loyAffil } : null
          };
        })() : null
      });
      journal.stop();
      journal = null;
      this._committing = true;
      clearTimeout(this._draftTimer);
      this._draftTimer = null;
      await new Promise(r => setTimeout(r, 900));
      this._dropDraft();
      this.close();
    } catch (e) {
      this._committing = false;
      if (journal) {
        try { await journal.undo(); }
        catch (failure) {
          console.error("warhammer-dbc | chargen rollback", failure);
          ui.notifications.error("Откат регистрации выполнен не полностью. Проверьте лист перед повторным сохранением.");
        } finally { journal.stop(); }
      }
      console.error("warhammer-dbc | chargen", e);
      ui.notifications.error("Не удалось внести персонажа в реестр — подробности в консоли.");
      file?.classList.remove("stamping");
    } finally { this._busy = false; }
  }
}
