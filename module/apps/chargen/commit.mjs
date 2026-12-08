// module/apps/chargen/commit.mjs
// Финализация мастера создания персонажа: сбор итогового payload и запись в реестр через sheet._applyCreation().

import { isDivinationsEnabled } from "../../helpers/houserules.mjs";
import { isAeldariBranch } from "../../constants/aeldari-chargen.mjs";
import { walksPaths } from "./constants.mjs";

export class CharGenCommitMixin {
  async _create() {
    if (this._busy || this._firstBlocked() >= 0) return;
    this._busy = true;
    const S = this.S;
    const file = this.element.querySelector(".cg-file");
    file?.classList.add("stamping");
    try {
      const upd = {};
      if (S.name && S.name !== this.actor.name) upd.name = S.name;
      if (S.img && S.img !== this.actor.img) upd.img = S.img;
      if (this._needsVirtue() && S.virtue) upd["system.virtue"] = S.virtue;
      if (Object.keys(upd).length) await this.actor.update(upd);
      await this._prepareTraining();
      await this._preparePsyPowers();
      await this._prepareTechPowers();
      const { skillPicks, talentPicks } = this._trainingPicks();
      await this._prepareGear();
      const gearLibraryPicks = new Map((this._gearPlan?.requests || [])
        .filter(req => (S.gearRefs[req.index] || []).length)
        .map(req => [req.index, { refs: [...S.gearRefs[req.index]], qty: req.qty, quality: req.quality, qualities: req.qualities, tierQualities: req.tierQualities }]));
      const aspirAllowed = isAeldariBranch(S.raceKey)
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
        subCharPicks: { ...(S.subCharPicks || {}) }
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
      await this.sheet._applyCreation({
        raceKey: S.raceKey, subraceKey: S.subKey, alignment: this._noAlign() ? "loyalist" : S.align,
        paths: walksPaths(S) ? S.paths : null,
        aeldariOrigin,
        archKey: S.archKey, ynnariPast: S.ynnariPast, harlequinPast: S.harlequinPast,
        navigatorHouse: this.navigatorHouse ? { key: this.navigatorHouse.key, mutationKey: S.navigatorMutation } : null,
        spliceAdaptations: S.raceKey === "splice"
          ? { base: { ...(S.spliceBase || {}) }, extras: [...(S.spliceExtras || [])], unnatural: S.spliceUnnatural || "" }
          : null,
        charRolls: this._rollVals(),
        aptitudes: [...(S.aptitudes || [])],
        aspirations: aspirAllowed
          ? { list: aspirList, autoApply: S.aspirAutoApply !== false, fx: this._aspirationFx?.() }
          : null,
        divination: divPayload,
        faith: this._faithEligible()
          ? { key: S.faith, patronSaint: S.patronSaint.trim(), prayers: [...S.prayers], miracle: S.miracle }
          : null,
        geneSeed: S.raceKey === "astartes" ? { legion: S.legion, chapter: S.chapter, cultureLegion: S.cultLegion, cultureChapter: S.cultChapter, nlOrigin: this._nlState().any ? S.nlOrigin : "" } : null,
        gearPicks: [...S.gearPicks], gearLibraryPicks, skillPicks, talentPicks, psychicPicks: [...S.psyPicks], techPicks: [...(S.techPicks || [])],
        infValue: this._infValue(), gearPointPicks: S.gp.map(c => ({ ref: c.ref, quality: c.quality })),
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
      this._dropDraft();
      await new Promise(r => setTimeout(r, 900));
      this.close();
    } catch (e) {
      console.error("warhammer-dbc | chargen", e);
      ui.notifications.error("Не удалось внести персонажа в реестр — подробности в консоли.");
      file?.classList.remove("stamping");
    } finally { this._busy = false; }
  }
}
