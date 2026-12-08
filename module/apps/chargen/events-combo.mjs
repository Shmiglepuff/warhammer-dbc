// module/apps/chargen/events-combo.mjs
// События DOM, drag-and-drop раскладки, фильтры поиска и тематический выпадающий комбобокс (.cg-combo).

import { GROUP_SKILL_SPECIALTIES } from "../../constants/skills.mjs";
import { originsFor, originByRoll } from "../../nightlords/chargen.mjs";
import { decorateCogFrame } from "../../sheets/v2/legacy-sheet.mjs";
import { syncTerminalCasing } from "../../ui/cogitator-terminal.mjs";
import { imperialFaithByKey } from "../../constants/imperial-faith.mjs";
import { originByRoll as loyalOriginByRoll } from "../../loyalists/throne.mjs";
import { aspirationTablesFor, aspirationById } from "../../constants/aspirations.mjs";
import { divinationByRoll } from "../../constants/divinations.mjs";
import { HOMEWORLDS, homeworldByKey } from "../../constants/homeworlds.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  SPLICE_ADAPTATION_BY_KEY, SPLICE_UNNATURAL_STATS, SPLICE_MAX_EXTRAS, computeSpliceSummary
} from "../../constants/splice-adaptations.mjs";
import { SUBRACE_DATA } from "../../constants/races.mjs";
import { isAeldariBranch, EXODITE_MAIDEN_WORLDS } from "../../constants/aeldari-chargen.mjs";
import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "../../constants/aeldari-origins.mjs";
import {
  DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS
} from "../../constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES } from "../../constants/harlequin-masques.mjs";
import {
  CH, TAROT_CIPHERS, APT_MAX, APT_PRESETS, STEPS,
  PATH_STEP_COST, pathStepsUsed,
  POINT_BUY_MIN, POINT_BUY_MAX, pointBuyStepCost,
  parseFateRollTable, evaluateFateRoll
} from "./constants.mjs";

const GROUP_SKILL_EN_SET = new Set([
  "Common Lore", "Forbidden Lore", "Scholastic Lore",
  "Linguistics", "Navigation", "Operate", "Trade"
]);

function clearPrefixedPicks(map, prefix) {
  if (!map || typeof map !== "object") return;
  for (const k of Object.keys(map)) {
    if (k.startsWith(prefix)) delete map[k];
  }
}

function setPickSlot(targetMap, specId, slot, value) {
  const arr = Array.isArray(targetMap[specId]) ? [...targetMap[specId]] : (targetMap[specId] ? [targetMap[specId]] : []);
  arr[slot] = value;
  targetMap[specId] = arr;
}

function ensureHomeworldState(S) {
  return (S.homeworld ||= {
    key: "",
    autoApply: true,
    search: "",
    statPick: "",
    optionId: "",
    skillPick: "",
    talentPick: "",
    customSpec: "",
    friendlyLores: [],
    corRollVal: 0
  });
}

export class CharGenEventsComboMixin {
  /** Первичная привязка делегированных обработчиков событий на элемент окна. */
  _bindEvents() {
    const el = this.element;
    el.addEventListener("click", ev => this._onClick(ev));
    el.addEventListener("change", ev => this._onChange(ev));
    // Клавиатура: Enter или Alt+→ — далее, Alt+← — назад (не в полях ввода).
    el.addEventListener("keydown", ev => {
      if (this._comboKeydown(ev)) return;
      if (ev.key === "Enter" && ev.target.matches?.("[data-hw-lore-custom]")) {
        ev.preventDefault();
        this._addCustomHomeworldLore();
        return;
      }
      const typing = ev.target.closest?.("input, textarea, select, [contenteditable]");
      if ((ev.key === "Enter" && !typing && !ev.shiftKey) || (ev.altKey && ev.key === "ArrowRight")) {
        ev.preventDefault();
        const vis = this._visibleSteps();
        if (this.S.step === vis[vis.length - 1]) { if (this._firstBlocked() < 0) this._create(); }
        else if (!this._blocker(this.S.step)) this._go(this._stepDir(1));
      } else if (ev.altKey && ev.key === "ArrowLeft") { ev.preventDefault(); this._go(this._stepDir(-1)); }
    });
    el.addEventListener("focusin", ev => {
      const combo = ev.target.closest?.(".cg-combo");
      if (combo && ev.target.matches("input")) this._openCombo(combo);
    });
    el.addEventListener("pointerdown", ev => {
      if (ev.target.closest?.(".cg-combo-menu")) return;
      const btn = ev.target.closest?.("[data-combo-toggle]");
      if (btn) {
        ev.preventDefault();
        const combo = btn.closest(".cg-combo");
        if (this._comboEl === combo && this._comboMenu?.classList.contains("open")) this._closeCombo();
        else { combo?.querySelector("input")?.focus(); this._openCombo(combo, { showAll: true }); }
        return;
      }
      if (!ev.target.closest?.(".cg-combo")) this._closeCombo();
    });
    el.addEventListener("scroll", () => { if (this._comboEl) this._positionCombo(); }, { capture: true, passive: true });
    el.addEventListener("pointerover", ev => {
      const card = ev.target.closest?.("[data-gear-detail]");
      if (card && !card.contains(ev.relatedTarget)) this._showGearDetail(card.dataset.gearDetail);
    });
    el.addEventListener("input", ev => {
      if (ev.target.matches("[data-name]")) {
        this.S.name = ev.target.value;
        for (const other of this.element.querySelectorAll("[data-name]")) if (other !== ev.target) other.value = ev.target.value;
        this._saveDraft();
      }
      this._onInput(ev);
    });
    el.addEventListener("dragstart", ev => {
      const v = ev.target.closest?.("[data-vi][draggable]"); if (!v) return;
      ev.dataTransfer.setData("text/plain", v.dataset.vi); ev.dataTransfer.effectAllowed = "move";
      v.classList.add("dragging");
    });
    el.addEventListener("dragend", ev => ev.target.closest?.(".dragging")?.classList.remove("dragging"));
    el.addEventListener("dragover", ev => {
      const t = ev.target.closest?.("[data-char], [data-pool]"); if (!t) return;
      ev.preventDefault(); el.querySelectorAll(".drop").forEach(x => x !== t && x.classList.remove("drop")); t.classList.add("drop");
    });
    el.addEventListener("dragleave", ev => ev.target.closest?.(".drop")?.classList.remove("drop"));
    el.addEventListener("drop", ev => {
      const t = ev.target.closest?.("[data-char], [data-pool]"); if (!t) return;
      ev.preventDefault();
      const raw = ev.dataTransfer.getData("text/plain").trim();
      if (!raw) return;
      const vi = Number(raw);
      const vals = this.S.sets?.[this.S.active]?.vals || [];
      if (!Number.isInteger(vi) || vi < 0 || vi >= vals.length) return;
      if (t.dataset.char) this._assign(t.dataset.char, vi);
      else { const k = CH.find(c => this.S.assign[c] === vi); if (k) delete this.S.assign[k]; }
      this.render();
    });
  }

  /** Пост-рендер синхронизация рамки когитатора, черновика, прогрева и фильтров. */
  _afterRender() {
    decorateCogFrame(this.element, "+++ ДАННЫЕ ОСВЯЩЕНЫ ЛИТАНИЕЙ ЦЕЛОСТНОСТИ +++");
    syncTerminalCasing(this.element, { actor: this.actor, activeTab: STEPS[this.S.step]?.key || "origin" });
    this._saveDraft();
    this._prewarm();
    if (STEPS[this.S.step].key === "chars" && this.S.charMode !== "pointbuy" && !this.S.rolled) this._animateRoll();
    for (const input of this.element.querySelectorAll("[data-gear-search]")) {
      const q = input.value.trim().toLocaleLowerCase("ru");
      if (!q) continue;
      const request = input.closest(".cg-gear-request");
      for (const option of request?.querySelectorAll(".cg-gear-option") || [])
        option.hidden = !option.dataset.search.includes(q);
    }
    for (const input of this.element.querySelectorAll("[data-psy-search], [data-tech-search], [data-ael-search], [data-free-talent-search], [data-hw-search]")) {
      if (input.value.trim()) this._onInput({ target: input });
    }
  }

  _resetAeldariOriginFields({ keepPast = false } = {}) {
    const S = this.S;
    S.aelWorld = ""; S.aelBand = ""; S.aelBandNoStats = false; S.solarFlareBrother = "";
    S.drukhariDistrict = ""; S.drukhariFaction = ""; S.drukhariFactionNoStats = false;
    S.drukhariDropImmortality = false; S.infDropRoll = 0;
    S.harlequinMasque = ""; S.harlequinRoleMask = "light";
    S.exoditeWorld = "standard"; S.exoditeWorldName = "";
    S.ynnariRevenant = false; S.psyAwakening = false;
    S.aelOriginPicks = {}; S.archCharPicks = {}; S.subCharPicks = {};
    S.aelOriginTab = ""; S.aelOriginQuery = ""; S.drukhariFactionCat = "kabals";
    if (!keepPast) { S.ynnariPast = ""; S.harlequinPast = ""; }
  }

  _addCustomHomeworldLore() {
    const hw = ensureHomeworldState(this.S);
    const grpEl = this.element?.querySelector("[data-hw-lore-group]");
    const inpEl = this.element?.querySelector("[data-hw-lore-custom]");
    const grp = grpEl?.value === "forbiddenLore" ? "forbiddenLore" : "scholasticLore";
    const spec = String(inpEl?.value || "").trim();
    if (!spec) return;
    const val = `${grp}:${spec}`;
    hw.friendlyLores ||= [];
    if (hw.friendlyLores.includes(val)) {
      if (inpEl) inpEl.value = "";
      return;
    }
    const maxPicks = this._homeworldResearchInfo?.().maxPicks ?? 6;
    if (hw.friendlyLores.length >= maxPicks) {
      ui.notifications?.warn(`Достигнут лимит дружественных специализаций (${maxPicks}).`);
      return;
    }
    hw.friendlyLores.push(val);
    if (inpEl) inpEl.value = "";
    return this.render();
  }

  async _onClick(ev) {
    const t = ev.target.closest("[data-go],[data-act],[data-group],[data-race],[data-sub],[data-nav-house],[data-nav-mutation],[data-splice-base],[data-splice-extra],[data-splice-unnat],[data-past],[data-align],[data-virtue],[data-agroup],[data-arch],[data-faith],[data-prayer],[data-miracle],[data-legion],[data-nl-origin],[data-chapter],[data-set],[data-reroll],[data-gear-detail],[data-loy-mind],[data-loy-origin],[data-loy-affil],[data-hw-key],[data-hw-stat],[data-hw-opt],[data-hw-skill],[data-hw-talent],[data-hw-lore],[data-hw-lore-rm],[data-gp-kind],[data-gp-add],[data-gp-del],[data-apt],[data-apt-rm],[data-apt-preset],[data-apt-swap],[data-aspir-roll],[data-aspir-clear],[data-aspir-choice],[data-div-up],[data-div-down],[data-div-talent],.cg-pool .cg-val,[data-char],[data-path],[data-pgroup],[data-pgrade],[data-pdel],[data-path-active],[data-ael-tab],[data-dr-fcat],[data-ael-world],[data-ael-band],[data-dr-dist],[data-dr-fac],[data-hq-masque],[data-hq-role],[data-ex-world],[data-solar-brother],[data-char-mode],[data-pb-dec],[data-pb-inc],[data-shift-clear],[data-xp-preset],[data-fate-val],[data-he-unnat-mode],[data-he-psy],[data-free-talent-tab],[data-skill-upgrade]");
    if (!t || !this.element.contains(t)) return;
    // Чекбоксы с data-act обрабатываются в _onChange, чтобы не срабатывать дважды.
    if (t.matches?.('input[type="checkbox"]')) return;
    const S = this.S, d = t.dataset;
    if (d.charMode === "roll" || d.charMode === "pointbuy") {
      S.charMode = d.charMode;
      return this.render();
    }
    if (d.pbDec && CH.includes(d.pbDec)) {
      S.pointBuy ||= Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN]));
      const cur = Math.max(POINT_BUY_MIN, Math.min(POINT_BUY_MAX, Number(S.pointBuy[d.pbDec]) || POINT_BUY_MIN));
      if (cur > POINT_BUY_MIN) S.pointBuy[d.pbDec] = cur - 1;
      return this.render();
    }
    if (d.pbInc && CH.includes(d.pbInc)) {
      S.pointBuy ||= Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN]));
      const cur = Math.max(POINT_BUY_MIN, Math.min(POINT_BUY_MAX, Number(S.pointBuy[d.pbInc]) || POINT_BUY_MIN));
      const step = pointBuyStepCost(cur);
      if (cur < POINT_BUY_MAX && step <= this._pointBuyLeft()) S.pointBuy[d.pbInc] = cur + 1;
      return this.render();
    }
    if (d.shiftClear != null) {
      const idx = Number(d.shiftClear);
      if (Array.isArray(S.charShifts) && S.charShifts[idx]) S.charShifts[idx] = { from: "", to: "" };
      return this.render();
    }
    if (d.xpPreset != null) {
      S.xpStart = Math.max(0, Math.floor(Number(d.xpPreset) || 0));
      this._sanitizeFreeTalentPicks?.();
      return this.render();
    }
    if (d.pathActive != null) {
      S.activePathKey = String(d.pathActive || "");
      return this.render();
    }
    if (d.fateVal != null) {
      S.fateRollValue = Number(d.fateVal);
      S.fateRollDie = 0;
      return this.render();
    }
    if (d.heUnnatMode) {
      S.halfEldarUnnaturalMode = d.heUnnatMode === "one4" ? "one4" : "two2";
      if (S.halfEldarUnnaturalMode === "one4") {
        S.halfEldarUnnaturalStats = [S.halfEldarUnnaturalStats?.[0] || "", ""];
      }
      return this.render();
    }
    if (d.hePsy && ["none", "bound", "unbound"].includes(d.hePsy)) {
      S.halfEldarPsyker = d.hePsy;
      return this.render();
    }
    if (d.freeTalentTab && ["t1", "t2", "t3"].includes(d.freeTalentTab)) {
      S.freeTalentTab = d.freeTalentTab;
      return this.render();
    }
    if (d.skillUpgrade) {
      const [idxStr, slotStr] = d.skillUpgrade.split(":");
      const idx = Number(idxStr), slot = Number(slotStr);
      const choice = this._trainingPlan?.skillPlan?.choices?.[idx];
      const cap = Number(choice?.upgradeSlots) || 0;
      if (cap > 0) {
        S.skillUpgrades ||= {};
        const arr = Array.isArray(S.skillUpgrades[idx]) ? [...S.skillUpgrades[idx]] : [];
        const at = arr.indexOf(slot);
        if (at >= 0) arr.splice(at, 1);
        else {
          if (arr.length >= cap) arr.shift();
          arr.push(slot);
        }
        S.skillUpgrades[idx] = arr;
        return this.render();
      }
    }
    if (d.aptRm) {
      S.aptitudes = (S.aptitudes || []).filter(k => k !== d.aptRm);
      if (S.aptSwapSlot === d.aptRm) S.aptSwapSlot = null;
      return this.render();
    }
    if (d.aptSwap) {
      S.aptSwapSlot = S.aptSwapSlot === d.aptSwap ? null : d.aptSwap;
      return this.render();
    }
    if (d.aptPreset) {
      const p = APT_PRESETS.find(x => x.key === d.aptPreset);
      if (p) { S.aptitudes = [...p.apts]; S.aptSwapSlot = null; }
      return this.render();
    }
    if (d.apt) {
      S.aptitudes ||= [];
      const at = S.aptitudes.indexOf(d.apt);
      if (at >= 0) {
        S.aptitudes.splice(at, 1);
        if (S.aptSwapSlot === d.apt) S.aptSwapSlot = null;
      } else if (S.aptitudes.length < APT_MAX) {
        S.aptitudes.push(d.apt);
      } else {
        const swapIdx = S.aptSwapSlot ? S.aptitudes.indexOf(S.aptSwapSlot) : -1;
        if (swapIdx >= 0) {
          S.aptitudes[swapIdx] = d.apt;
          S.aptSwapSlot = null;
        } else {
          S.aptitudes.shift();
          S.aptitudes.push(d.apt);
        }
      }
      return this.render();
    }
    if (d.aspirRoll != null) {
      const idx = Number(d.aspirRoll);
      const align = this._aspirAlign?.() || S.align;
      const table = aspirationTablesFor(align)[idx];
      if (!table) return;
      const r = (await new Roll("1d10").evaluate()).total;
      const id = `${table.key}:${r}`;
      const entry = aspirationById(id);
      this._syncAspirationTables?.();
      if (S.aspirations?.[idx]) S.aspirations[idx] = { id, choice: "", up: "", down: ["", ""] };
      ui.notifications.info(`${table.label}: d10 = ${r} → ${entry?.name || id}`);
      return this.render();
    }
    if (d.aspirClear != null) {
      const idx = Number(d.aspirClear);
      this._syncAspirationTables?.();
      if (S.aspirations?.[idx]) S.aspirations[idx] = { id: "", choice: "", up: "", down: ["", ""] };
      return this.render();
    }
    if (d.aspirChoice) {
      const [idxStr, stat] = d.aspirChoice.split(":");
      const idx = Number(idxStr);
      this._syncAspirationTables?.();
      if (S.aspirations?.[idx]) S.aspirations[idx].choice = S.aspirations[idx].choice === stat ? "" : stat;
      return this.render();
    }
    if (d.divUp) {
      S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
      S.divination.up = S.divination.up === d.divUp ? "" : d.divUp;
      return this.render();
    }
    if (d.divDown) {
      S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
      S.divination.down = S.divination.down === d.divDown ? "" : d.divDown;
      return this.render();
    }
    if (d.divTalent) {
      S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
      S.divination.talent = S.divination.talent === d.divTalent ? "" : d.divTalent;
      return this.render();
    }
    if (d.gearDetail) return this._showGearDetail(d.gearDetail);
    if (d.gpKind) { S.gpKind = d.gpKind; S.gpAll = false; await this._gpPrepare(); return this.render(); }
    if (d.gpAdd) {
      const o = (this._gpOptions || []).find(x => x.value === d.gpAdd);
      if (o) S.gp.push({ ref: o.value, name: o.name, img: o.img, rarity: o.rarity, quality: "common" });
      return this.render();
    }
    if (d.gpDel != null) { S.gp.splice(Number(d.gpDel), 1); return this.render(); }
    if (d.go != null) return this._go(Number(d.go));
    if (d.group != null) { S.group = d.group; return this.render(); }
    if (d.race) {
      if (d.race === S.raceKey) return;
      S.raceKey = d.race; S.subKey = ""; S.navigatorHouse = ""; S.navigatorMutation = "";
      S.paths = []; S.activePathKey = "";
      S.charShifts = [];
      S.fateRollValue = null; S.fateRollDie = 0;
      S.halfEldarUnnaturalMode = "two2"; S.halfEldarUnnaturalStats = ["", ""]; S.halfEldarPsyker = "none";
      this._resetAeldariOriginFields();
      if (isAeldariBranch(S.raceKey)) {
        S.align = "loyalist";
        S.virtue = ""; S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = "";
        S.aelAspirationsEnabled = false;
        S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
      } else if (S.raceKey === "sslyth") {
        S.align = "renegade";
        S.virtue = ""; S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = "";
      }
      if (S.raceKey !== "splice") {
        S.spliceBase = { sensory: "", defensive: "", offensive: "" };
        S.spliceExtras = [];
        S.spliceUnnatural = "";
      }
      S.infArch = null; S.infArchRolls = []; S.loyAffil = ""; S.loyOrigin = ""; S.loyPick = [];
      this._syncAspirationTables?.();
      this._dropUnavailableArch();
      this._invalidateGear();
      this._newSets(); return this.render();
    }
    if (d.sub != null) {
      const prevSubKey = S.subKey;
      const prevSub = SUBRACE_DATA[prevSubKey];
      const nextSub = SUBRACE_DATA[d.sub];
      const prevBonus = this.sheet._creationBonusRolls(S.raceKey, this._pastKey(), prevSubKey);
      const nextBonus = this.sheet._creationBonusRolls(S.raceKey, this._pastKey(), d.sub);
      const infChanged = (Number(prevSub?.infBestOf) || 1) !== (Number(nextSub?.infBestOf) || 1)
        || (Number(prevSub?.charMods?.inf) || 0) !== (Number(nextSub?.charMods?.inf) || 0);
      S.subKey = d.sub; S.navigatorHouse = ""; S.navigatorMutation = ""; S.subCharPicks = {};
      if (S.subKey) { S.drukhariDropImmortality = false; S.infDropRoll = 0; }
      if (infChanged) { S.infArch = null; S.infArchRolls = []; }
      const shiftCap = this._charShiftLimit();
      if (Array.isArray(S.charShifts) && S.charShifts.length > shiftCap) {
        S.charShifts = S.charShifts.slice(0, shiftCap);
      }
      this._dropUnavailableArch(); this._invalidateGear(); this._invalidateTraining();
      if (prevBonus !== nextBonus) this._newSets();
      return this.render();
    }
    if (d.navHouse) {
      if (S.navigatorHouse !== d.navHouse) { S.navigatorHouse = d.navHouse; S.navigatorMutation = ""; this._invalidateTraining(); }
      return this.render();
    }
    if (d.navMutation) { S.navigatorMutation = d.navMutation; return this.render(); }
    if (d.spliceUnnat) {
      if (SPLICE_UNNATURAL_STATS.includes(d.spliceUnnat)) S.spliceUnnatural = d.spliceUnnat;
      return this.render();
    }
    if (d.spliceBase) {
      const grp = d.spliceBase, key = d.key;
      const item = SPLICE_ADAPTATION_BY_KEY[key];
      if (item && item.group === grp) {
        S.spliceBase ||= { sensory: "", defensive: "", offensive: "" };
        S.spliceBase[grp] = key;
        if (Array.isArray(S.spliceExtras)) S.spliceExtras = S.spliceExtras.filter(k => k !== key);
      }
      return this.render();
    }
    if (d.spliceExtra) {
      const key = d.spliceExtra;
      if (SPLICE_ADAPTATION_BY_KEY[key]) {
        S.spliceExtras ||= [];
        const at = S.spliceExtras.indexOf(key);
        if (at >= 0) {
          S.spliceExtras.splice(at, 1);
        } else {
          const sp = computeSpliceSummary(S.spliceBase, S.spliceExtras);
          if (!sp.baseKeys.includes(key) && sp.extraCount < SPLICE_MAX_EXTRAS) S.spliceExtras.push(key);
        }
      }
      return this.render();
    }
    if (d.past) {
      if (S[d.pk] === d.past) return;
      S[d.pk] = d.past;
      S.subKey = ""; S.paths = []; S.activePathKey = ""; S.archKey = ""; S.archGroup = ""; S.infArch = null; S.infArchRolls = [];
      this._resetAeldariOriginFields({ keepPast: true });
      this._dropUnavailableArch();
      this._invalidateGear();
      this._newSets();
      return this.render();
    }
    if (d.aelTab != null) { S.aelOriginTab = d.aelTab; S.aelOriginQuery = ""; return this.render(); }
    if (d.drFcat) { S.drukhariFactionCat = d.drFcat; S.aelOriginQuery = ""; return this.render(); }
    if (d.aelWorld != null) {
      S.aelWorld = S.aelWorld === d.aelWorld ? "" : d.aelWorld;
      clearPrefixedPicks(S.aelOriginPicks, "world_");
      this._invalidateTraining();
      return this.render();
    }
    if (d.aelBand != null) {
      S.aelBand = S.aelBand === d.aelBand ? "" : d.aelBand;
      S.solarFlareBrother = "";
      clearPrefixedPicks(S.aelOriginPicks, "band_");
      this._invalidateTraining();
      return this.render();
    }
    if (d.drDist != null) {
      S.drukhariDistrict = S.drukhariDistrict === d.drDist ? "" : d.drDist;
      clearPrefixedPicks(S.aelOriginPicks, "district_");
      this._invalidateTraining();
      return this.render();
    }
    if (d.drFac != null) {
      S.drukhariFaction = S.drukhariFaction === d.drFac ? "" : d.drFac;
      clearPrefixedPicks(S.aelOriginPicks, "faction_");
      this._invalidateTraining();
      return this.render();
    }
    if (d.hqMasque != null) {
      S.harlequinMasque = S.harlequinMasque === d.hqMasque ? "" : d.hqMasque;
      clearPrefixedPicks(S.aelOriginPicks, "masque_");
      this._invalidateTraining();
      return this.render();
    }
    if (d.hqRole) {
      S.harlequinRoleMask = d.hqRole;
      return this.render();
    }
    if (d.exWorld) {
      S.exoditeWorld = d.exWorld;
      return this.render();
    }
    if (d.solarBrother) {
      S.solarFlareBrother = d.solarBrother;
      S.aelOriginPicks ||= {};
      clearPrefixedPicks(S.aelOriginPicks, "band_");
      S.aelOriginPicks.band_brother = d.solarBrother;
      return this.render();
    }
    if (d.pgroup != null) { S.pathGroup = d.pgroup; return this.render(); }
    if (d.pgrade) {
      const [iStr, g] = d.pgrade.split(":");
      const i = Number(iStr);
      const budget = this._pathStepBudget();
      if (S.paths[i] && PATH_STEP_COST[g]) {
        const otherSteps = pathStepsUsed(S.paths) - (PATH_STEP_COST[S.paths[i].grade] || 1);
        if (otherSteps + PATH_STEP_COST[g] <= budget) S.paths[i].grade = g;
      }
      return this.render();
    }
    if (d.pdel != null) {
      const [removed] = S.paths.splice(Number(d.pdel), 1);
      if (removed && S.activePathKey === removed.key) S.activePathKey = S.paths.at(-1)?.key || "";
      return this.render();
    }
    if (d.path) {
      const budget = this._pathStepBudget();
      const i = S.paths.findIndex(p => p.key === d.path);
      if (i >= 0) {
        const [removed] = S.paths.splice(i, 1);
        if (removed && S.activePathKey === removed.key) S.activePathKey = S.paths.at(-1)?.key || "";
      } else {
        const rem = budget - pathStepsUsed(S.paths);
        const wasEmpty = S.paths.length === 0;
        if (rem >= 2) S.paths.push({ key: d.path, grade: "next" });
        else if (rem === 1) S.paths.push({ key: d.path, grade: "novice" });
        else {
          ui.notifications?.warn(`Лимит стартовых Путей (${budget} шагов) исчерпан — понизьте ступень или уберите один из Путей.`);
          return this.render();
        }
        if (wasEmpty) S.activePathKey = d.path;
      }
      return this.render();
    }
    if (d.loyAffil != null) { S.loyAffil = S.loyAffil === d.loyAffil ? "" : d.loyAffil; return this.render(); }
    if (d.loyMind) { S.loyMindset = d.loyMind; return this.render(); }
    if (d.loyOrigin != null) { S.loyOrigin = S.loyOrigin === d.loyOrigin ? "" : d.loyOrigin; S.loyPick = []; return this.render(); }
    if (d.hwKey != null) {
      const prev = ensureHomeworldState(S);
      const nextKey = prev.key === d.hwKey ? "" : d.hwKey;
      S.homeworld = {
        key: nextKey,
        autoApply: prev.autoApply !== false,
        search: prev.search || "",
        statPick: "", optionId: "", skillPick: "", talentPick: "",
        customSpec: "", friendlyLores: [], corRollVal: 0
      };
      return this.render();
    }
    if (d.hwStat) {
      const hw = ensureHomeworldState(S);
      hw.statPick = hw.statPick === d.hwStat ? "" : d.hwStat;
      return this.render();
    }
    if (d.hwOpt) {
      const hw = ensureHomeworldState(S);
      hw.optionId = hw.optionId === d.hwOpt ? "" : d.hwOpt;
      return this.render();
    }
    if (d.hwSkill) {
      const hw = ensureHomeworldState(S);
      hw.skillPick = hw.skillPick === d.hwSkill ? "" : d.hwSkill;
      return this.render();
    }
    if (d.hwTalent) {
      const hw = ensureHomeworldState(S);
      hw.talentPick = hw.talentPick === d.hwTalent ? "" : d.hwTalent;
      return this.render();
    }
    if (d.hwLore) {
      const hw = ensureHomeworldState(S);
      hw.friendlyLores ||= [];
      const at = hw.friendlyLores.indexOf(d.hwLore);
      if (at >= 0) {
        hw.friendlyLores.splice(at, 1);
      } else {
        const maxPicks = this._homeworldResearchInfo?.().maxPicks ?? 6;
        if (hw.friendlyLores.length >= maxPicks) {
          ui.notifications?.warn(`Достигнут лимит дружественных специализаций (${maxPicks}).`);
          return;
        }
        hw.friendlyLores.push(d.hwLore);
      }
      return this.render();
    }
    if (d.hwLoreRm) {
      const hw = ensureHomeworldState(S);
      hw.friendlyLores = (hw.friendlyLores || []).filter(v => v !== d.hwLoreRm);
      return this.render();
    }
    if (d.virtue) { S.virtue = S.virtue === d.virtue ? "" : d.virtue; return this.render(); }
    if (d.align) {
      S.align = d.align;
      S.infArch = null;
      S.loyAffil = "";
      if (S.align !== "loyalist") {
        S.loyOrigin = ""; S.loyPick = []; S.virtue = "";
        S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = "";
      }
      this._syncAspirationTables?.(); this._dropUnavailableArch(); this._invalidateGear();
      return this.render();
    }
    if (d.agroup != null) { S.archGroup = d.agroup; return this.render(); }
    if (d.arch) {
      if (S.archKey !== d.arch) S.archCharPicks = {};
      S.archKey = d.arch;
      S.infArch = null; S.infArchRolls = [];
      this._invalidateGear();
      S.prayers = S.prayers.slice(0, this._prayerCount());
      if (!this._startingMiracle()) S.miracle = "";
      return this.render();
    }
    if (d.faith) {
      S.faith = d.faith;
      S.faithDetail = { kind: "tradition", id: d.faith };
      if (!imperialFaithByKey(d.faith)?.patron) S.patronSaint = "";
      S.prayers = S.prayers.slice(0, this._prayerCount());
      return this.render();
    }
    if (d.prayer) {
      S.faithDetail = { kind: "prayer", id: d.prayer };
      const index = S.prayers.indexOf(d.prayer);
      if (index >= 0) S.prayers.splice(index, 1);
      else if (S.prayers.length < this._prayerCount()) S.prayers.push(d.prayer);
      return this.render();
    }
    if (d.miracle) {
      S.faithDetail = { kind: "miracle", id: d.miracle };
      S.miracle = S.miracle === d.miracle ? "" : d.miracle;
      return this.render();
    }
    if (d.legion) { S.legion = d.legion === S.legion ? "" : d.legion; S.chapter = ""; this._nlRevalidate(); this._invalidateTraining(); return this.render(); }
    if (d.nlOrigin !== undefined) {
      if (d.nlOrigin === "roll") {
        const r = (await new Roll("1d10").evaluate()).total;
        const o = originByRoll(originsFor(this._nlState().cloaked), r);
        S.nlOrigin = o?.key || "";
        ui.notifications.info(`${this._nlState().cloaked ? "Путь во тьму" : "Происхождение"}: d10 = ${r} → ${o?.name || "—"}`);
      } else S.nlOrigin = d.nlOrigin;
      this._invalidateTraining(); return this.render();
    }
    if (d.chapter != null) { S.chapter = d.chapter; this._invalidateTraining(); return this.render(); }
    if (d.reroll != null) {
      ev.stopPropagation();
      const si = Number(d.reroll);
      const b = this.sheet._creationBonusRolls(S.raceKey, this._pastKey(), S.subKey);
      S.sets[si] = this.sheet._rollCharSet(b);
      if (si === S.active) { S.assign = {}; S.armed = null; }
      S.rolled = false; return this.render();
    }
    if (d.set != null) { const si = Number(d.set); if (si !== S.active) { S.active = si; S.assign = {}; S.armed = null; this.render(); } return; }
    if (t.matches(".cg-pool .cg-val")) { const vi = Number(d.vi); S.armed = S.armed === vi ? null : vi; return this.render(); }
    if (d.char) {
      if (S.armed != null) this._assign(d.char, S.armed);
      else if (S.assign[d.char] != null) delete S.assign[d.char];
      else return;
      return this.render();
    }
    switch (d.act) {
      case "prev": return this._go(this._stepDir(-1));
      case "next": return this._go(this._stepDir(1));
      case "clear": S.assign = {}; S.armed = null; return this.render();
      case "auto-order": S.assign = {}; CH.forEach((k, i) => { S.assign[k] = i; }); S.armed = null; S.rolled = true; return this.render();
      case "auto-arch": this._autoAssign(); return this.render();
      case "pb-balance": this._balancePointBuy(); return this.render();
      case "pb-reset": this._resetPointBuy(); return this.render();
      case "roll-fate": {
        const tbl = this.race?.fateRoll ? parseFateRollTable(this.race.fateRoll) : null;
        if (!tbl) return;
        const r = (await new Roll(tbl.formula).evaluate()).total;
        const val = evaluateFateRoll(this.race.fateRoll, r);
        S.fateRollDie = r;
        S.fateRollValue = val;
        ui.notifications?.info(`Очки Судьбы (${tbl.formula}): выпало ${r} → ${val}`);
        return this.render();
      }
      case "apt-auto": this._autoAptitudes(); return this.render();
      case "apt-clear": S.aptitudes = []; S.aptSwapSlot = null; return this.render();
      case "ael-roll-origin": {
        const rnd = list => list[Math.floor((CONFIG.Dice.randomUniform?.() ?? Math.random()) * list.length)];
        const kind = d.originKind || S.aelOriginTab;
        if (kind === "world") {
          const picked = rnd(AELDARI_WORLDS);
          S.aelWorld = picked.id;
          clearPrefixedPicks(S.aelOriginPicks, "world_");
          this._invalidateTraining();
          ui.notifications?.info(`Мир-Корабль: ${picked.label}`);
        } else if (kind === "band") {
          const picked = rnd(AELDARI_CORSAIR_BANDS);
          S.aelBand = picked.id; S.solarFlareBrother = "";
          clearPrefixedPicks(S.aelOriginPicks, "band_");
          this._invalidateTraining();
          ui.notifications?.info(`Корсарская группа: ${picked.label}`);
        } else if (kind === "district") {
          const legal = DRUKHARI_DISTRICTS.filter(x => (!x.truebornOnly || S.subKey === "truebornDrukhari") && (!x.noTrueborn || S.subKey !== "truebornDrukhari"));
          const picked = rnd(legal.length ? legal : DRUKHARI_DISTRICTS);
          S.drukhariDistrict = picked.id;
          clearPrefixedPicks(S.aelOriginPicks, "district_");
          this._invalidateTraining();
          ui.notifications?.info(`Район Комморры: ${picked.label}`);
        } else if (kind === "faction") {
          const cat = S.drukhariFactionCat;
          const pool = cat === "cults" ? DRUKHARI_WYCH_CULTS : cat === "covens" ? DRUKHARI_COVENS : DRUKHARI_KABALS;
          const picked = rnd(pool);
          S.drukhariFaction = picked.id;
          clearPrefixedPicks(S.aelOriginPicks, "faction_");
          this._invalidateTraining();
          ui.notifications?.info(`Фракция Друкхари: ${picked.label}`);
        } else if (kind === "masque") {
          const picked = rnd(HARLEQUIN_MASQUES);
          S.harlequinMasque = picked.id;
          clearPrefixedPicks(S.aelOriginPicks, "masque_");
          this._invalidateTraining();
          ui.notifications?.info(`Маска Арлекинов: ${picked.label}`);
        } else if (kind === "exworld") {
          const picked = rnd(EXODITE_MAIDEN_WORLDS);
          S.exoditeWorld = picked.id;
          ui.notifications?.info(`Девичий Мир: ${picked.label}`);
        }
        return this.render();
      }
      case "ael-clear-origin": {
        const kind = d.originKind || S.aelOriginTab;
        if (kind === "world") { S.aelWorld = ""; clearPrefixedPicks(S.aelOriginPicks, "world_"); }
        else if (kind === "band") { S.aelBand = ""; S.solarFlareBrother = ""; clearPrefixedPicks(S.aelOriginPicks, "band_"); }
        else if (kind === "district") { S.drukhariDistrict = ""; clearPrefixedPicks(S.aelOriginPicks, "district_"); }
        else if (kind === "faction") { S.drukhariFaction = ""; clearPrefixedPicks(S.aelOriginPicks, "faction_"); }
        else if (kind === "masque") { S.harlequinMasque = ""; clearPrefixedPicks(S.aelOriginPicks, "masque_"); }
        this._invalidateTraining();
        return this.render();
      }
      case "aspir-roll-all": {
        this._syncAspirationTables?.();
        const align = this._aspirAlign?.() || S.align;
        const tables = aspirationTablesFor(align);
        const rolled = [];
        for (let i = 0; i < tables.length; i++) {
          const r = (await new Roll("1d10").evaluate()).total;
          const id = `${tables[i].key}:${r}`;
          const e = aspirationById(id);
          S.aspirations[i] = { id, choice: "", up: "", down: ["", ""] };
          rolled.push(`${tables[i].label}: ${e?.name || r}`);
        }
        ui.notifications.info(`Стремления (3×d10): ${rolled.join(" · ")}`);
        return this.render();
      }
      case "aspir-clear-all":
        S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
        return this.render();
      case "div-roll": {
        const r = (await new Roll("1d100").evaluate()).total;
        const entry = divinationByRoll(r);
        S.divination = {
          id: entry?.id || "", roll: r, up: "", down: "", talent: "",
          autoApply: S.divination?.autoApply !== false
        };
        ui.notifications.info(`Предсказание: d100 = ${String(r).padStart(2, "0")} → «${entry?.name || "?"}»`);
        return this.render();
      }
      case "div-clear":
        S.divination = { id: "", roll: 0, up: "", down: "", talent: "", autoApply: S.divination?.autoApply !== false };
        return this.render();
      case "gp-all": S.gpAll = true; return this.render();
      case "loy-roll": {
        const r = await new Roll("1d10").evaluate();
        const o = loyalOriginByRoll(r.total); if (o) { S.loyOrigin = o.name; S.loyPick = []; }
        ui.notifications.info(`Происхождение: 1d10 = ${r.total} — ${o?.name || "?"}`);
        return this.render();
      }
      case "hw-roll": {
        const r = (await new Roll("1d26").evaluate()).total;
        const picked = HOMEWORLDS[Math.max(0, Math.min(HOMEWORLDS.length - 1, r - 1))];
        if (picked) {
          const prev = ensureHomeworldState(S);
          S.homeworld = {
            key: picked.key,
            autoApply: prev.autoApply !== false,
            search: "",
            statPick: "", optionId: "", skillPick: "", talentPick: "",
            customSpec: "", friendlyLores: [], corRollVal: 0
          };
          ui.notifications?.info(`Родной мир: 1d26 = ${r} → ${picked.name} (${picked.modsText})`);
        }
        return this.render();
      }
      case "hw-clear": {
        const prev = ensureHomeworldState(S);
        S.homeworld = {
          key: "",
          autoApply: prev.autoApply !== false,
          search: prev.search || "",
          statPick: "", optionId: "", skillPick: "", talentPick: "",
          customSpec: "", friendlyLores: [], corRollVal: 0
        };
        return this.render();
      }
      case "hw-roll-cor": {
        const hw = ensureHomeworldState(S);
        const entry = homeworldByKey(hw.key);
        const formula = entry?.fx?.corRoll;
        if (formula) {
          const r = (await new Roll(formula).evaluate()).total;
          hw.corRollVal = Math.max(1, Number(r) || 1);
          ui.notifications?.info(`${entry.name}: стартовая Порча (${formula}) = ${hw.corRollVal}`);
        }
        return this.render();
      }
      case "hw-lore-add":
        return this._addCustomHomeworldLore();
      case "tarot-flip": {
        const idx = Math.floor(Math.random() * TAROT_CIPHERS.length);
        S.tarot = TAROT_CIPHERS[idx];
        S.infBonus = Math.ceil((CONFIG.Dice.randomUniform?.() ?? Math.random()) * 5) || 1;
        return this.render();
      }
      case "random": return this._randomize();
      case "restart": {
        const ok = await foundry.applications.api.DialogV2.confirm({ classes: ["warhammer-dbc"], window: { title: "Начать заново" }, content: "<p>Сбросить все выборы мастера и черновик?</p>", rejectClose: false });
        if (!ok) return;
        this._dropDraft(); this._resetState(); return this.render();
      }
      case "portrait": {
        const FP = foundry.applications.apps.FilePicker.implementation;
        return new FP({ type: "image", current: S.img, callback: p => { S.img = p; this.render(); } }).browse();
      }
      case "create": return this._create();
    }
  }

  _updateTrainingWild(input) {
    const S = this.S, skill = input.dataset.skillWild != null;
    const raw = skill ? input.dataset.skillWild : input.dataset.talentWild;
    if (raw == null) return false;
    const [index, slot] = raw.split(":").map(Number);
    const target = skill ? S.skillChoices : S.talentChoices;
    (target[index] ||= [])[slot] = input.value;
    return true;
  }

  async _onChange(ev) {
    const t = ev.target, S = this.S;
    if (t.matches("[data-xp-start]")) {
      S.xpStart = Math.max(0, Math.floor(Number(t.value) || 0));
      this._sanitizeFreeTalentPicks?.();
      this.render();
    }
    else if (t.matches("[data-shift-from]")) {
      const idx = Number(t.dataset.shiftFrom);
      S.charShifts ||= [];
      S.charShifts[idx] ||= { from: "", to: "" };
      S.charShifts[idx].from = t.value;
      if (S.charShifts[idx].to === t.value) S.charShifts[idx].to = "";
      this.render();
    }
    else if (t.matches("[data-shift-to]")) {
      const idx = Number(t.dataset.shiftTo);
      S.charShifts ||= [];
      S.charShifts[idx] ||= { from: "", to: "" };
      S.charShifts[idx].to = t.value;
      this.render();
    }
    else if (t.matches("[data-he-unnat-stat]")) {
      const idx = Number(t.dataset.heUnnatStat);
      S.halfEldarUnnaturalStats ||= ["", ""];
      S.halfEldarUnnaturalStats[idx] = t.value;
      if (idx === 0 && S.halfEldarUnnaturalStats[1] === t.value) S.halfEldarUnnaturalStats[1] = "";
      this.render();
    }
    else if (t.matches("[data-free-talent]")) {
      const raw = String(t.dataset.freeTalent || "");
      const colon = raw.indexOf(":");
      if (colon > 0) {
        const tk = raw.slice(0, colon);
        const name = raw.slice(colon + 1);
        const cap = Number(this.arch?.freeTalentPool?.[tk]) || 0;
        S.freeTalentPicks ||= { t1: [], t2: [], t3: [] };
        const arr = (S.freeTalentPicks[tk] ||= []);
        const at = arr.indexOf(name);
        if (t.checked && at < 0 && arr.length < cap) arr.push(name);
        if (!t.checked && at >= 0) arr.splice(at, 1);
        this._refreshTraining();
        this._saveDraft();
      }
    }
    else if (t.matches("[data-racial-skill-slot]")) {
      const slot = Number(t.dataset.racialSkillSlot);
      S.racialBonusSkills ||= ["", ""];
      const val = String(t.value || "").trim();
      const prevRaw = String(S.racialBonusSkills[slot] || "");
      const prevMatch = prevRaw.match(/^([^(]+?)\s*\((.*)\)\s*$/);
      const prevBase = prevMatch ? prevMatch[1].trim() : prevRaw.trim();
      const prevSpec = prevMatch ? prevMatch[2].trim() : "";
      if (GROUP_SKILL_EN_SET.has(val)) {
        S.racialBonusSkills[slot] = (prevBase === val && prevSpec) ? `${val} (${prevSpec})` : val;
      } else {
        S.racialBonusSkills[slot] = val;
      }
      this.render();
    }
    else if (t.matches("[data-racial-skill-spec]")) {
      const slot = Number(t.dataset.racialSkillSpec);
      S.racialBonusSkills ||= ["", ""];
      const cur = String(S.racialBonusSkills[slot] || "");
      const base = cur.replace(/\s*\(.*\)\s*$/, "").trim();
      const spec = String(t.value || "").trim();
      if (base) S.racialBonusSkills[slot] = spec ? `${base} (${spec})` : base;
      this._refreshTraining();
      this._saveDraft();
    }
    else if (t.matches('[data-act="toggle-psy-awakening"]')) {
      S.psyAwakening = !!t.checked;
      this._invalidateTraining();
      this.render();
    }
    else if (t.matches('[data-act="toggle-ynnari-revenant"]')) {
      S.ynnariRevenant = !!t.checked;
      this._invalidateTraining();
      this.render();
    }
    else if (t.matches('[data-act="toggle-drop-immortality"]')) {
      S.drukhariDropImmortality = !!t.checked;
      if (S.drukhariDropImmortality && !(S.infDropRoll > 0)) {
        const r = await new Roll("3d5").evaluate();
        S.infDropRoll = r.total;
        ui.notifications?.info(`Отказ от «Цены Бессмертия»: +${r.total} к стартовому Влиянию (3d5).`);
      } else if (!S.drukhariDropImmortality) {
        S.infDropRoll = 0;
      }
      this.render();
    }
    else if (t.matches('[data-act="toggle-band-nostats"]')) {
      S.aelBandNoStats = !!t.checked;
      this.render();
    }
    else if (t.matches('[data-act="toggle-faction-nostats"]')) {
      S.drukhariFactionNoStats = !!t.checked;
      this.render();
    }
    else if (t.matches('[data-act="toggle-ael-aspirations"]')) {
      S.aelAspirationsEnabled = !!t.checked;
      if (!S.aelAspirationsEnabled) {
        S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
      } else {
        this._syncAspirationTables?.();
      }
      this.render();
    }
    else if (t.matches("[data-ael-pick]")) {
      const [specId, slotStr] = t.dataset.aelPick.split(":");
      S.aelOriginPicks ||= {};
      setPickSlot(S.aelOriginPicks, specId, Number(slotStr) || 0, t.value);
      this.render();
    }
    else if (t.matches("[data-arch-pick]")) {
      const [specId, slotStr] = t.dataset.archPick.split(":");
      S.archCharPicks ||= {};
      setPickSlot(S.archCharPicks, specId, Number(slotStr) || 0, t.value);
      this.render();
    }
    else if (t.matches("[data-sub-pick]")) {
      const [specId, slotStr] = t.dataset.subPick.split(":");
      S.subCharPicks ||= {};
      setPickSlot(S.subCharPicks, specId, Number(slotStr) || 0, t.value);
      this.render();
    }
    else if (t.matches("[data-cult]")) { S.cultLegion = t.value; S.cultChapter = ""; this._nlRevalidate(); this._invalidateTraining(); this.render(); }
    else if (t.matches("[data-cultch]")) { S.cultChapter = t.value; this._invalidateTraining(); this.render(); }
    else if (t.matches("[data-agroup-select]")) { S.archGroup = t.value; this.render(); }
    else if (t.matches("[data-skill-choice]")) { S.skillChoices[Number(t.dataset.skillChoice)] = t.value; this._refreshTraining(); this._saveDraft(); }
    else if (t.matches("[data-talent-choice]")) { S.talentChoices[Number(t.dataset.talentChoice)] = t.value; this._refreshTraining(); this._saveDraft(); }
    else if (this._updateTrainingWild(t)) { this._refreshTraining(); this._saveDraft(); }
    else if (t.matches("[data-psy-power]")) {
      const id = t.dataset.psyPower, at = S.psyPicks.indexOf(id);
      const option = this._psyOptions.find(item => item.id === id);
      if (t.checked && at < 0 && option && this._psySpent() + option.cost <= this._psyGrant()) S.psyPicks.push(id);
      if (!t.checked && at >= 0) S.psyPicks.splice(at, 1);
      this._refreshTraining();
      this._saveDraft();
    }
    else if (t.matches("[data-tech-power]")) {
      S.techPicks ||= [];
      const id = t.dataset.techPower, at = S.techPicks.indexOf(id);
      const option = (this._techOptions || []).find(item => item.id === id);
      if (t.checked && at < 0 && option && this._techSpent() + option.cost <= this._techGrant()) S.techPicks.push(id);
      if (!t.checked && at >= 0) S.techPicks.splice(at, 1);
      this._refreshTraining();
      this._saveDraft();
    }
    else if (t.matches("[data-loy-pick]")) { (S.loyPick ||= [])[Number(t.dataset.loyPick)] = t.value; this.render(); }
    else if (t.matches('[data-act="hw-auto"]')) {
      const hw = ensureHomeworldState(S);
      hw.autoApply = !!t.checked;
      this.render();
    }
    else if (t.matches("[data-hw-cor-val]")) {
      const hw = ensureHomeworldState(S);
      const v = Math.floor(Number(t.value) || 0);
      hw.corRollVal = v > 0 ? Math.min(20, v) : 0;
      this.render();
    }
    else if (t.matches("[data-hw-custom-spec]")) {
      const hw = ensureHomeworldState(S);
      hw.customSpec = String(t.value || "").trim();
      this.render();
    }
    else if (t.matches("[data-aspir-slot]")) {
      const idx = Number(t.dataset.aspirSlot);
      this._syncAspirationTables?.();
      if (S.aspirations?.[idx]) S.aspirations[idx] = { id: t.value, choice: "", up: "", down: ["", ""] };
      this.render();
    }
    else if (t.matches("[data-aspir-auto]")) { S.aspirAutoApply = !!t.checked; this.render(); }
    else if (t.matches("[data-aspir-perf-up]")) {
      const idx = Number(t.dataset.aspirPerfUp);
      this._syncAspirationTables?.();
      if (S.aspirations?.[idx]) S.aspirations[idx].up = t.value;
      this.render();
    }
    else if (t.matches("[data-aspir-perf-down]")) {
      const [idxStr, subStr] = t.dataset.aspirPerfDown.split(":");
      const idx = Number(idxStr), sub = Number(subStr);
      this._syncAspirationTables?.();
      if (S.aspirations?.[idx]) {
        S.aspirations[idx].down = [String(S.aspirations[idx].down?.[0] || ""), String(S.aspirations[idx].down?.[1] || "")];
        S.aspirations[idx].down[sub] = t.value;
      }
      this.render();
    }
    else if (t.matches("[data-div-select]")) {
      S.divination = {
        id: t.value, roll: 0, up: "", down: "", talent: "",
        autoApply: S.divination?.autoApply !== false
      };
      this.render();
    }
    else if (t.matches("[data-div-auto]")) {
      S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
      S.divination.autoApply = !!t.checked;
      this.render();
    }
    else if (t.matches("[data-gp-q]")) { const c = S.gp[Number(t.dataset.gpQ)]; if (c) c.quality = t.value; this.render(); }
    else if (t.matches("[data-gear-choice]")) {
      S.gearPicks[Number(t.dataset.gearChoice)] = t.value;
      this.render();
    } else if (t.matches("[data-gear-ref]")) {
      S.gearDetail = t.dataset.gearRef;
      const index = Number(t.dataset.req), req = this._gearPlan?.requests.find(r => r.index === index);
      if (!req) return;
      const refs = S.gearRefs[index] ||= [];
      const at = refs.indexOf(t.dataset.gearRef);
      if (t.checked && at < 0 && refs.length < req.qty) refs.push(t.dataset.gearRef);
      if (!t.checked && at >= 0) refs.splice(at, 1);
      this.render();
    }
  }

  _onInput(ev) {
    const t = ev.target;
    if (t.matches("[data-hw-search]")) {
      const hw = ensureHomeworldState(this.S);
      hw.search = t.value;
      const q = t.value.trim().toLocaleLowerCase("ru");
      let visible = 0;
      for (const card of this.element.querySelectorAll(".cg-hw-grid .cg-hw-card")) {
        const hide = !!q && !(card.dataset.search || "").includes(q);
        card.hidden = hide;
        if (!hide) visible++;
      }
      const empty = this.element.querySelector("[data-hw-empty]");
      if (empty) empty.hidden = visible > 0;
      const countEl = this.element.querySelector("[data-hw-shown]");
      if (countEl) countEl.textContent = String(visible);
      this._saveDraft();
      return;
    }
    if (t.matches("[data-hw-custom-spec]")) {
      const hw = ensureHomeworldState(this.S);
      hw.customSpec = t.value;
      const wrap = t.closest(".cg-aspir-sub");
      if (wrap) wrap.classList.toggle("need", hw.autoApply !== false && !t.value.trim());
      this._saveDraft();
      return;
    }
    if (t.matches("[data-free-talent-search]")) {
      this.S.freeTalentSearch = t.value;
      const q = t.value.trim().toLocaleLowerCase("ru");
      for (const opt of this.element.querySelectorAll(".cg-ft-list .cg-ft-opt")) {
        opt.hidden = !!q && !(opt.dataset.search || "").includes(q);
      }
      this._saveDraft();
      return;
    }
    if (t.matches("[data-racial-skill-spec]")) {
      const slot = Number(t.dataset.racialSkillSpec);
      this.S.racialBonusSkills ||= ["", ""];
      const cur = String(this.S.racialBonusSkills[slot] || "");
      const base = cur.replace(/\s*\(.*\)\s*$/, "").trim();
      const spec = String(t.value || "").trim();
      if (base) this.S.racialBonusSkills[slot] = spec ? `${base} (${spec})` : base;
      const filled = (this.S.racialBonusSkills || []).slice(0, 2).filter(raw => {
        const s = String(raw || "").trim();
        if (!s) return false;
        const m = s.match(/^([^(]+?)\s*\((.*)\)\s*$/);
        if (m) return Boolean(m[2].trim());
        return !GROUP_SKILL_EN_SET.has(s);
      }).length;
      const badge = this.element.querySelector(".cg-racial-skills h4 small");
      if (badge) badge.textContent = `${filled}/2`;
      this._refreshTraining();
      this._saveDraft();
      return;
    }
    if (t.matches("[data-ael-search]")) {
      this.S.aelOriginQuery = t.value;
      const q = t.value.trim().toLocaleLowerCase("ru");
      let visible = 0;
      for (const card of this.element.querySelectorAll(".cg-ael-grid .cg-ael-card")) {
        const hide = !!q && !(card.dataset.search || "").includes(q);
        card.hidden = hide;
        if (!hide) visible++;
      }
      const empty = this.element.querySelector("[data-ael-empty]");
      if (empty) empty.hidden = visible > 0;
      const countEl = this.element.querySelector("[data-ael-shown]");
      if (countEl) countEl.textContent = String(visible);
      this._saveDraft();
      return;
    }
    if (t.matches("[data-ex-world-name]")) {
      this.S.exoditeWorldName = t.value;
      this._saveDraft();
      return;
    }
    if (t.matches("[data-patron-saint]")) {
      this.S.patronSaint = t.value;
      const block = this._blocker(this.S.step);
      const next = this.element.querySelector('[data-act="next"]');
      if (next) next.disabled = !!block;
      this._saveDraft();
      return;
    }
    if (this._updateTrainingWild(t)) {
      this._refreshTraining();
      this._saveDraft();
      const combo = t.closest?.(".cg-combo");
      if (combo) this._openCombo(combo);
      return;
    }
    if (t.matches("[data-psy-search]")) {
      this.S.psySearch = t.value;
      const q = t.value.trim().toLocaleLowerCase("ru");
      for (const group of this.element.querySelectorAll("[data-psy-group]")) {
        let visible = 0;
        for (const option of group.querySelectorAll(".cg-psy-power:not(.cg-tech-power)")) {
          option.hidden = !!q && !option.dataset.search.includes(q);
          if (!option.hidden) visible++;
        }
        group.hidden = !visible;
        if (q) group.open = true;
      }
      return;
    }
    if (t.matches("[data-tech-search]")) {
      this.S.techSearch = t.value;
      const q = t.value.trim().toLocaleLowerCase("ru");
      for (const group of this.element.querySelectorAll("[data-tech-group]")) {
        let visible = 0;
        for (const option of group.querySelectorAll(".cg-tech-power")) {
          option.hidden = !!q && !option.dataset.search.includes(q);
          if (!option.hidden) visible++;
        }
        group.hidden = !visible;
        if (q) group.open = true;
      }
      return;
    }
    if (t.matches("[data-gp-search]")) {
      this.S.gpSearch = t.value;
      clearTimeout(this._gpSearchTimer);
      this._gpSearchTimer = setTimeout(() => {
        this._gpSearchTimer = null;
        if (this.rendered) this.render();
      }, 220);
      return;
    }
    if (t.matches("[data-gear-search]")) {
      const index = t.dataset.gearSearch;
      this.S.gearSearch[index] = t.value;
      const q = t.value.trim().toLocaleLowerCase("ru");
      const request = t.closest(".cg-gear-request");
      for (const option of request?.querySelectorAll(".cg-gear-option") || [])
        option.hidden = !!q && !option.dataset.search.includes(q);
      return;
    }
    if (!t.matches("[data-arch-search]")) return;
    const q = t.value.trim().toLocaleLowerCase("ru");
    for (const card of this.element.querySelectorAll(".cg-grid.archs .cg-arch"))
      card.hidden = !!q && !card.dataset.search.includes(q);
    for (const group of this.element.querySelectorAll("[data-arch-group]"))
      group.hidden = ![...group.querySelectorAll(".cg-arch")].some(card => !card.hidden);
  }

  // ── Тематический выпадающий комбобокс специализаций (.cg-combo) ──────────
  _ensureComboMenu() {
    const host = this.element?.querySelector(".cg-root") || this.element;
    if (this._comboMenu && this._comboMenu.isConnected && this._comboMenu.parentElement === host) return this._comboMenu;
    this._comboMenu?.remove();
    const menu = document.createElement("div");
    menu.className = "cg-combo-menu";
    menu.setAttribute("role", "listbox");
    menu.addEventListener("pointerdown", ev => {
      const item = ev.target.closest?.("[data-combo-val]");
      if (!item) return;
      ev.preventDefault();
      this._pickCombo(item.dataset.comboVal);
    });
    host.appendChild(menu);
    this._comboMenu = menu;
    return menu;
  }

  _openCombo(combo, { showAll = false } = {}) {
    if (!combo) return;
    const gk = combo.dataset.comboGk;
    const all = GROUP_SKILL_SPECIALTIES[gk] || [];
    if (!all.length) return;
    const idx = Number(combo.dataset.comboIdx);
    const slot = Number(combo.dataset.comboSlot);
    const input = combo.querySelector("input");
    const curVal = String(input?.value || "").trim();
    const q = showAll ? "" : curVal.toLocaleLowerCase("ru");
    const siblings = new Set((this.S.skillChoices[idx] || [])
      .map((v, s) => s === slot ? "" : String(v || "").trim().toLocaleLowerCase("ru"))
      .filter(Boolean));
    // Если текущее значение полностью совпадает со списком — показываем весь список (как <select>).
    const exactMatch = all.some(x => x.toLocaleLowerCase("ru") === q);
    const filtered = (q && !exactMatch)
      ? all.filter(x => x.toLocaleLowerCase("ru").includes(q))
      : all;
    const menu = this._ensureComboMenu();
    if (this._comboEl && this._comboEl !== combo) this._comboEl.classList.remove("open");
    this._comboEl = combo;
    this._comboIdx = -1;
    combo.classList.add("open");
    menu.innerHTML = filtered.length
      ? filtered.map(x => {
          const isCur = x.toLocaleLowerCase("ru") === curVal.toLocaleLowerCase("ru");
          const isTaken = !isCur && siblings.has(x.toLocaleLowerCase("ru"));
          return `<div class="cg-combo-opt ${isCur ? "sel" : ""} ${isTaken ? "taken" : ""}" role="option" data-combo-val="${esc(x)}"><span class="ck">${isCur ? "✓" : ""}</span><span class="tx">${esc(x)}</span>${isTaken ? `<small>уже выбрано</small>` : ""}</div>`;
        }).join("")
      : `<div class="cg-combo-empty">Своя специализация: «${esc(curVal)}»</div>`;
    menu.classList.add("open");
    this._positionCombo();
  }

  _positionCombo() {
    const combo = this._comboEl, menu = this._comboMenu;
    if (!combo || !menu || !menu.classList.contains("open") || !combo.isConnected) return this._closeCombo();
    const host = menu.offsetParent || menu.parentElement || this.element;
    const hR = host.getBoundingClientRect();
    const r = combo.getBoundingClientRect();
    if (r.bottom < hR.top || r.top > hR.bottom) return this._closeCombo();
    const spaceBelow = Math.min(window.innerHeight, hR.bottom) - r.bottom - 10;
    const spaceAbove = r.top - Math.max(0, hR.top) - 10;
    const flip = spaceBelow < 190 && spaceAbove > spaceBelow;
    const maxH = Math.max(120, Math.min(300, (flip ? spaceAbove : spaceBelow) - 4));
    const w = Math.max(180, Math.round(r.width));
    const left = Math.max(6, Math.min(Math.round(r.left - hR.left - host.clientLeft), Math.round(hR.width - w - 8)));
    menu.style.width = `${w}px`;
    menu.style.left = `${left}px`;
    menu.style.maxHeight = `${Math.round(maxH)}px`;
    if (flip) {
      menu.style.top = "auto";
      menu.style.bottom = `${Math.round(hR.bottom - r.top + 3 - host.clientTop)}px`;
    } else {
      menu.style.bottom = "auto";
      menu.style.top = `${Math.round(r.bottom - hR.top + 3 - host.clientTop)}px`;
    }
  }

  _pickCombo(val) {
    const combo = this._comboEl;
    if (!combo) return;
    const input = combo.querySelector("input");
    if (input) {
      input.value = val;
      this._updateTrainingWild(input);
      this._refreshTraining();
      this._saveDraft();
    }
    this._closeCombo();
  }

  _closeCombo() {
    if (this._comboEl) { this._comboEl.classList.remove("open"); this._comboEl = null; }
    if (this._comboMenu) this._comboMenu.classList.remove("open");
    this._comboIdx = -1;
  }

  _comboKeydown(ev) {
    if (!this._comboEl || !this._comboMenu?.classList.contains("open")) return false;
    const opts = [...this._comboMenu.querySelectorAll(".cg-combo-opt")];
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); this._closeCombo(); return true; }
    if (ev.key === "Tab") { this._closeCombo(); return false; }
    if (!opts.length) return false;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      this._comboIdx = ev.key === "ArrowDown"
        ? (this._comboIdx + 1) % opts.length
        : (this._comboIdx <= 0 ? opts.length - 1 : this._comboIdx - 1);
      opts.forEach((o, k) => o.classList.toggle("hi", k === this._comboIdx));
      opts[this._comboIdx]?.scrollIntoView({ block: "nearest" });
      return true;
    }
    if (ev.key === "Enter" && this._comboIdx >= 0 && opts[this._comboIdx]) {
      ev.preventDefault(); ev.stopPropagation();
      this._pickCombo(opts[this._comboIdx].dataset.comboVal);
      return true;
    }
    return false;
  }
}
