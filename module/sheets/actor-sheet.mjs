// module/sheets/actor-sheet.mjs — ядро листа персонажа: рендер, getData, слушатели.
// Остальные методы — в module/sheets/character/*.mjs (подмешиваются applyMixins).
import { LOYAL_SIGNS } from "../loyalists/corruption.mjs";
import { saintContext } from "../loyalists/saint.mjs";
import { engineContext, wireEngine } from "../loyalists/engine.mjs";
import { MINDSETS, LOYALIST_ORIGINS, originByKey, godOwner, claimOf, AFFILIATIONS, affilKindFor, affilEntry } from "../loyalists/throne.mjs";
import { talentFatigueRules } from "../constants/talent-mechanics.mjs";
import { evalTest } from "../helpers/test.mjs";
import { changeInfamy, infamyContext, restoreInfamy, spendInfamy, painContext, spendPain, deadMightContext, spendDeadMight, VIRTUE_MIRROR } from "../apps/infamy-points.mjs";
import { CHAR_APTITUDES, aptitudeCat, charAptitudeSet } from "../constants/advancement.mjs";
import { buildBandSelectOptions, buildWorldSelectOptions, getBand, getWorld } from "../constants/aeldari-origins.mjs";
import { isAeldariBranch, effectiveAeldariBranch, buildExoditeWorldOptions, getExoditeWorld } from "../constants/aeldari-chargen.mjs";
import { PATH_BOOK, PATH_RULES } from "../constants/aeldari-path-book.mjs";
import { activeRows, gradeFacts, pathRequirementIssue, pickChoices, tokenChips } from "../constants/aeldari-path-engine.mjs";
import { AZURIANE_PATHS, PATH_GRADES, PATH_GRADE_ORDER, buildPathSelectOptions } from "../constants/aeldari-paths.mjs";
import { BODY_TYPES } from "../constants/body-map.mjs";
import { CHAOS_PATRONS, chaosPatronMeta } from "../constants/chaos-patron.mjs";
import { LOYAL_VIRTUES, loyalVirtueByKey } from "../constants/imperial-faith.mjs";
const AELDARI_NO_VIRTUE = new Set(["azuriane", "drukhari", "harlequin", "exodite", "ynnari", "corsair"]);
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { MELEE_STANCES, MELEE_TECHNIQUES, checkMeleeTechnique, pickMeleeTechniqueWeapon } from "../constants/combat.mjs";
import { getModEffects } from "../combat/weapon-mods.mjs";
import { handWeaponIds } from "../combat/hand-shield.mjs";
import { buildDrukhariDistrictOptions, buildDrukhariFactionOptions, getDrukhariDistrict, getDrukhariFaction } from "../constants/drukhari-factions.mjs";
import { isHaemonculus } from "../constants/haemonculus.mjs";
import { nightTabFor } from "../nightlords/core.mjs";
import { buildMasqueOptions, getMasque, buildHarlequinRoleMaskOptions, getHarlequinRoleMask } from "../constants/harlequin-masques.mjs";
import { POSSESSION_TALENTS, TWIN_SPIRIT_DEMONS, manifestProfile, twinSpiritMeta } from "../constants/possession.mjs";
import { AELDARI_RACES, RACES, RACE_GROUPS, SUBRACES } from "../constants/races.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { applyChatMode, chatMode, fateTerm, resolveCharFormula } from "../helpers/utils.mjs";
import { buildBioscan } from "./bioscan.mjs";
import { AttackMixin } from "./character/attack.mjs";
import { CreationMixin } from "./character/creation.mjs";
import { DialogMixin } from "./character/dialogs.mjs";
import { DrugMixin } from "./character/drugs.mjs";
import { EliteMixin } from "./character/elite.mjs";
import { EliteBecomeMixin } from "./character/elite-become.mjs";
import { FatigueMixin } from "./character/fatigue.mjs";
import { HealingMixin } from "./character/healing.mjs";
import { MutationMixin } from "./character/mutations.mjs";
import { PickerMixin } from "./character/pickers.mjs";
import { PowerMixin } from "./character/powers.mjs";
import { PsyMixin } from "./character/psy.mjs";
import { RollMixin } from "./character/rolls.mjs";
import { SanityMixin } from "./character/sanity.mjs";
import { XENO_THEMES, _applyEffectExtras, _charLabel, _computeWoundHealing, _groupGifts, applyMixins } from "./character/shared.mjs";
import { CONDITIONS_DEF, buildGetData } from "./sheet-helpers.mjs";
import { WhActorSheetBase, wrapLegacyDom } from "./v2/legacy-sheet.mjs";
import { bindGeneral } from "./character/listeners/general.mjs";
import { bindAdvance } from "./character/listeners/advance.mjs";
import { bindPaths } from "./character/listeners/paths.mjs";
import { bindPowers } from "./character/listeners/powers.mjs";
import { bindItems } from "./character/listeners/items.mjs";
import { bindConditions, bindConditionsUI } from "./character/listeners/conditions.mjs";
import { bindCombat } from "./character/listeners/combat.mjs";
import { esc } from "../helpers/html.mjs";
import { ensureActorTabTemplate } from "../helpers/template-loader.mjs";
import { resolveHitScan } from "../ui/cogitator-terminal.mjs";

export class WarhammerCharacterSheet extends WhActorSheetBase {

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc","sheet","actor","character","wh-holo"],
      template: "systems/warhammer-dbc/templates/actor/character-sheet.hbs",
      width: 1140, height: 940,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "stats" }]
    });
  }

  _savedScrollTops = {};
  _geneSeedOpen = false;
  _combatCollapse = { stance: false, tech: false };
  // Свёрнутые категории вкладки снаряжения (ключ категории → свёрнута?).
  _gearCollapse = {};
  // Носители (оружие/броня), у которых свёрнут список установленных улучшений.
  _gearHostCollapse = new Set();
  _wizardPrompted = false;

  // Страховка поверх scrollable V2 (при перерисовке через actor.update и т.п.).
  _saveScrollPositions() {
    const root = this.element;
    if (!(root instanceof HTMLElement)) return;
    root.querySelectorAll(".sheet-body, .skills-advance-scroll").forEach((el, i) => {
      this._savedScrollTops[i] = el.scrollTop;
    });
  }

  _restoreScrollPositions() {
    const root = this.element;
    if (!(root instanceof HTMLElement)) return;
    root.querySelectorAll(".sheet-body, .skills-advance-scroll").forEach((el, i) => {
      if (this._savedScrollTops[i] !== undefined) el.scrollTop = this._savedScrollTops[i];
    });
  }

  async render(force = false, options = {}) {
    this._saveScrollPositions();
    return super.render(force, options);
  }

  // Показать/скрыть под-строки установленных улучшений конкретного носителя
  // (оружия/брони) на вкладке снаряжения. Строки-описания при сворачивании
  // прячутся; при разворачивании остаются скрытыми (раскрываются кнопкой ▸).
  _applyGearHostCollapse(html, hid) {
    const collapsed = !!this._gearHostCollapse?.has(hid);
    html.find(`.gear-modsub-row[data-host-id="${hid}"]`).css("display", collapsed ? "none" : "");
    if (collapsed) html.find(`.ability-detail-row[data-host-id="${hid}"]`).css("display", "none");
    html.find(`.gear-mods-toggle[data-host-id="${hid}"]`).toggleClass("collapsed", collapsed);
  }

  // ── Одержимый: переключение Проявления (+ тест Cor+20 при входе) ───────────
  async _toggleManifest() {
    const sys = this.actor.system;
    const p   = sys.possession || {};
    const now = !p.manifested;
    const meta = twinSpiritMeta(p.demon || "katart");
    const updates = { "system.possession.manifested": now };

    if (now) {
      // Вход в Проявление — тест Cor+20; при Провале +1 Порчи.
      const cor    = sys.corruption?.value ?? 0;
      const target = Math.min(100, cor + 20);
      const roll   = await (new Roll("1d100")).evaluate();
      const success = evalTest(roll.total, target).success;
      if (!success) updates["system.corruption.value"] = Math.min(100, cor + 1);
      const body = `
        <div class="wh-poss-card" style="--gc:${meta.color}">
          <div class="wh-poss-card-h">⛧ ПРОЯВЛЕНИЕ — ${meta.label} (${meta.godLabel})</div>
          <div class="wh-poss-card-r">Тест Cor+20: <b>${roll.total}</b> против <b>${target}</b> —
            <span class="${success ? "ok" : "bad"}">${success ? "Успех" : "Провал: +1 Порчи"}</span></div>
          <div class="wh-poss-card-n">Демон перестраивает тело в боевую форму. Броня/одежда сплавляются с формой.</div>
        </div>`;
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), flavor: body });
    } else {
      ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `<div class="wh-poss-card" style="--gc:${meta.color}"><div class="wh-poss-card-h">Демон заключён — смертная форма</div></div>`
      });
    }
    await this.actor.update(updates);
  }

  // ── getData ───────────────────────────────────────────────────────────────

  getData(options = {}) {
    const context = super.getData();
    const system  = this.actor.system;

    // Какие вкладки реально строятся в этом проходе:
    //  • при обычном открытии/перерисовке персонажа — «stats» + активная (+ предыдущая);
    //  • при точечной достройке одной ленивой вкладки (_hydrateLazyTab) — только она;
    //  • у Демона / Демон-Принца шаблоны без ленивых вкладок → строим всё.
    const activeTab = this._legacyTabs?.primary || "stats";
    const isChar = this.actor.type === "character";
    const whTabOn = options?.onlyTab
      ? { [options.onlyTab]: true }
      : Object.fromEntries(["stats", activeTab, ...(this._whWarm || [])].map(t => [t, true]));
    const need = (tab) => !isChar || !!whTabOn[tab];
    context.whTabOn = whTabOn;

    if (this.isEditable && !this.actor.getFlag("warhammer-dbc", "setupDone") && !system.race && !system.archetype) {
      context.setupWelcome = {
        title: "Зарегистрировать нового персонажа",
        description: "Мастер проведёт через выбор мировоззрения, расы, архетипа, склонностей и снаряжения, а затем автоматически заполнит лист.",
        icon: "fa-user-plus",
        buttonClass: "char-wizard-btn",
        buttonIcon: "fa-wand-magic-sparkles",
        buttonLabel: "Открыть мастер создания",
        hint: "Позже мастер и выбор элитного архетипа доступны на вкладке «Способности»."
      };
    }

    Object.assign(context, buildGetData(this.actor, isChar ? whTabOn : null));

    // ── Бой: сворачиваемые Стойки/Приёмы + метки для свёрнутого заголовка ────
    context.combatStanceCollapsed = !!this._combatCollapse?.stance;
    context.combatTechCollapsed   = !!this._combatCollapse?.tech;

    // ── Снаряжение: сохранённое состояние сворачивания категорий ────────────
    context.gearCollapse = this._gearCollapse || {};
    if (need("combat")) {
      const _STANCE_NAMES = { standard: "Стандартная", aggressive: "Агрессивная",
        defensive: "Защитная", covering: "Прикрывающая", springing: "Пружинящая", rapidstrike: "Частокол" };
      context.combatStanceLabel = _STANCE_NAMES[system.meleeStance] || "Стандартная";
      // Стойки — описание собирается из модификаторов MELEE_STANCES (стр. 38).
      const sg = (v) => (v > 0 ? `+${v}` : `−${Math.abs(v)}`);
      const cur = MELEE_STANCES[system.meleeStance] ? system.meleeStance : "standard";
      context.combatStances = Object.entries(MELEE_STANCES).map(([key, d]) => {
        const fx = [];
        if (d.wsBonus) fx.push(`WS ${sg(d.wsBonus)}`);
        if (d.dodgeBonus) fx.push(`Уклонение ${sg(d.dodgeBonus)}`);
        if (d.parryBonus) fx.push(`Парирование ${sg(d.parryBonus)}`);
        if (d.targetEvadeMod) fx.push(`Избегания цели ${sg(d.targetEvadeMod)}`);
        if (d.meleeAttackedMod) fx.push(`рукопашные атаки по нему ${sg(d.meleeAttackedMod)}`);
        if (d.note) fx.push(d.note);
        return { key, label: d.label, active: key === cur, desc: fx.map(t => t.replace(/[.\s]+$/, "")).join(". ").concat(fx.length ? "." : "") || "Без модификаторов." };
      });
      context.combatStanceDesc = context.combatStances.find(st => st.active)?.desc ?? "";
      // Приёмы ближнего боя из MELEE_TECHNIQUES (включая талантные Swift / Lightning Attack).
      const { mainId, offId } = handWeaponIds(this.actor);
      const balModOf = (w) => getModEffects(this.actor, w).balanceMod || 0;
      context.combatTechniques = Object.entries(MELEE_TECHNIQUES).map(([key, d]) => {
        const isTalentTech = !!d.talentReq;
        const pick = pickMeleeTechniqueWeapon(this.actor, d, { preferredIds: [mainId, offId], balanceModOf: balModOf });
        const chk  = checkMeleeTechnique(this.actor, d, pick.weapon, { balanceMod: pick.weapon ? balModOf(pick.weapon) : 0 });
        const locked = !chk.hasTalent;
        const unbalanced = chk.hasTalent && !!pick.weapon && !chk.balanceOk;
        const subParts = [d.action || "Полудействие"];
        if (d.minBalance != null) subParts.push(`Бал. ≥ ${d.minBalance}`);
        const tooltip = [
          d.enLabel ? `${d.label} (${d.enLabel})` : d.label,
          d.note,
          chk.reason ? `⚠ ${chk.reason}` : ""
        ].filter(Boolean).join("\n");
        return {
          key, label: d.label, action: subParts.join(" · "), modLabel: d.modLabel || `WS ${d.wsBonus >= 0 ? "+" : "−"}${Math.abs(d.wsBonus || 0)}`,
          isTalentTech, locked, unbalanced, tooltip
        };
      });
    }

    // ── Снаряжение: сенсор нагрузки (когитатор) ─────────────────────────────
    const _enc = system.encumbrance || {};
    const _encMax = Number(_enc.max) || 0, _encCur = Number(_enc.current) || 0;
    const _pct = _encMax ? Math.round((_encCur / _encMax) * 100) : 0;
    context.encumbrancePct   = Math.max(0, Math.min(100, _pct));
    context.encumbranceOver  = _pct > 100;
    context.encumbranceLevel = _pct >= 100 ? "over" : _pct >= 66 ? "heavy" : "ok";

    // ── Показатели: сенсоры Порчи/Безумия (когитатор) ───────────────────────
    const _cor = system.corruption || {};
    const _corLimit = Number(_cor.limit) || 100;
    const _corPct = Math.round(((Number(_cor.value) || 0) / _corLimit) * 100);
    context.corruptionPct = Math.max(0, Math.min(100, _corPct));
    context.corruptionLevel = _corPct >= 80 ? "over" : _corPct >= 50 ? "heavy" : "ok";
    const _insLimit = Number(system.insanity?.limit) || 100;
    const _insPct = Math.round(((Number(system.insanity?.value) || 0) / _insLimit) * 100);
    context.insanityLimit = _insLimit;
    context.insanityPct = Math.max(0, Math.min(100, _insPct));
    context.insanityLevel = _insPct >= 70 ? "over" : _insPct >= 40 ? "heavy" : "ok";

    // ── Прочие сенсоры (шапка + Развитие) ───────────────────────────────────
    const _xp = system.experience || {};
    const _xpTot = Number(_xp.total) || 0, _xpSpent = Number(_xp.spent) || 0;
    context.xpPct = _xpTot ? Math.max(0, Math.min(100, Math.round((_xpSpent / _xpTot) * 100))) : 0;
    // Очки Судьбы — пипсы
    const _fVal = Number(system.fate?.value) || 0, _fMax = Number(system.fate?.max) || 0;
    context.fatePips = Array.from({ length: Math.min(10, Math.max(0, _fMax)) }, (_, i) => ({ on: (i + 1) <= _fVal }));
    // Усталость — шкала
    const _fatVal = Number(system.fatigue?.value) || 0, _fatMax = Number(system.fatigue?.max) || 0;
    const _fatPct = _fatMax ? Math.round((_fatVal / _fatMax) * 100) : 0;
    context.fatiguePct = Math.max(0, Math.min(100, _fatPct));
    context.fatigueLevel = _fatPct >= 100 ? "over" : _fatPct >= 66 ? "heavy" : "ok";

    context.races = RACES;
    // Сгруппированный список рас для optgroup
    context.raceGroups = RACE_GROUPS.map(g => ({
      label: g.label,
      races: g.races.filter(k => RACES[k]).map(k => ({ key: k, label: RACES[k].label }))
    }));
    const currentRace = RACES[system.race];
    // Иннари и Арлекины своих субрас не имеют — берут субрасы «Прошлого»
    // (Иннари из Эльданар остаётся Эльданаром).
    const pastKey = system.race === "ynnari" ? system.ynnariPast
                  : system.race === "harlequin" ? system.harlequinPast : "";
    const subKeys = currentRace?.subraces?.length ? currentRace.subraces : (RACES[pastKey]?.subraces || []);
    context.availableSubraces = subKeys.map(key => ({ key, label: SUBRACES[key] }));
    context.hasSubraces = context.availableSubraces.length > 0;
    context.isAeldari = AELDARI_RACES.includes(system.race);
    context.isYnnari  = system.race === "ynnari";
    // Фактор Прибыли (Вольный Торговец): бонус = ФП ÷ 10 (как у характеристик)
    context.profitFactorBonus = Math.floor((Number(system.profitFactor) || 0) / 10);
    // Иннари: выбор «Прошлого» (бывшей расы) и её бонусы + Черты Иннари.
    context.ynnariPast      = system.ynnariPast || "";
    context.ynnariPastLabel = RACES[system.ynnariPast]?.label || "";
    context.ynnariPastOptions = (RACES.ynnari.pastRaces || [])
      .map(k => ({ key: k, label: RACES[k]?.label || k }));
    // Арлекин: выбор «Прошлого» (изначальной расы) и её бонусы + Черты Арлекина.
    context.isHarlequin        = system.race === "harlequin";
    context.harlequinPast      = system.harlequinPast || "";
    context.harlequinPastLabel = RACES[system.harlequinPast]?.label || "";
    context.harlequinPastOptions = (RACES.harlequin.pastRaces || [])
      .map(k => ({ key: k, label: RACES[k]?.label || k }));
    // Пути Аэльдари: тяжёлый разбор gradeFacts нужен только на «Способностях» / «Записях».
    if (need("abilities") || need("notes")) {
      const pathRows = Array.isArray(system.paths) ? system.paths
        : (system.paths ? Object.values(system.paths) : []);
      const activeSet = new Set(activeRows(system));
      const PATH_ICON = { "Путь Видящих": "fa-eye", "Путь Воина": "fa-khanda" };
      context.charPaths = pathRows.map((row, idx) => {
        const key   = row.key || "";
        const grade = row.grade || "";
        const path  = AZURIANE_PATHS[key];
        const book  = PATH_BOOK[key] || null;
        const gradeIdx = PATH_GRADE_ORDER.indexOf(grade);
        const cumChar = {};
        let cumCor = 0;
        const grades = PATH_GRADE_ORDER.filter(gk => path?.grades?.[gk]).map(gk => {
          const g = path.grades[gk];
          const reached = PATH_GRADE_ORDER.indexOf(gk) <= gradeIdx;
          if (reached) {
            for (const [ck, cv] of Object.entries(g.auto?.charBonus || {})) cumChar[ck] = (cumChar[ck] || 0) + cv;
            if (g.auto?.corLimit) cumCor = Math.max(cumCor, g.auto.corLimit);
          }
          const f = gradeFacts(g.desc);
          return { key: gk, label: PATH_GRADES[gk], reached, current: gk === grade, lost: gk === "lost",
            skills: f.skills.map(x => x.label), talents: f.talents, traits: f.traits,
            unnatural: f.unnatural.map(u => `Unnatural ${u.abbr} (+${u.val})`), items: f.items };
        });
        const autoBits = [];
        for (const [ck, cv] of Object.entries(cumChar)) autoBits.push(`Unnatural ${CHARACTERISTICS[ck]?.abbr || ck.toUpperCase()} (+${cv})`);
        if (cumCor) autoBits.push(`+${cumCor} к лимиту Порчи`);
        const slots = (tokens, kind) => tokens.filter(t => t.pick).flatMap((t, ti) => Array.from({ length: t.pick }, (_, n) => {
          const val = (row.picks?.[kind] || [])[ti * 10 + n] || "";
          return { kind, slot: ti * 10 + n, type: t.type || "", value: val,
            options: pickChoices(t.type).map(o => ({ ...o, selected: o.value === val })) };
        }));
        const active = activeSet.has(row);
        return {
          idx, key, grade, active,
          pathOptions:  buildPathSelectOptions(key),
          label:        path?.label || "",
          group:        path?.group || "Прочие Пути",
          icon:         PATH_ICON[path?.group] || (key === "damnation" ? "fa-skull" : "fa-gem"),
          short:        book?.short || "", lore: book?.lore || "",
          req:          pathRequirementIssue(system, key),
          special:      book?.special || "", extra: book?.extra || "",
          friendly:     tokenChips((book?.friendly || []).filter(t => !t.pick)),
          forbidden:    tokenChips((book?.forbidden || []).filter(t => !t.pick)),
          fSlots: book ? slots(book.friendly, "f") : [], xSlots: book ? slots(book.forbidden, "x") : [],
          hasSkills:    !!book && (book.friendly.length || book.forbidden.length),
          grades,
          gradeSteps:   grades.map(g => ({ key: g.key, label: g.label, reached: g.reached, current: g.current, lost: g.lost })),
          autoLabel:    autoBits.join(", ")
        };
      });
      context.pathRules = PATH_RULES;
    }

    // Происхождение Аэльдари (вкладка Записи): все 5 ветвей (включая Прошлое Иннари) и Полуэльдары
    const effBranch = effectiveAeldariBranch(system.race, system.ynnariPast);
    context.isDrukhari          = system.race === "drukhari";
    context.showCraftworld      = effBranch === "azuriane" || system.race === "halfEldar";
    context.showDrukhariOrigin  = effBranch === "drukhari";
    context.showHarlequinOrigin = effBranch === "harlequin";
    context.showExoditeOrigin   = effBranch === "exodite";
    context.showCorsairBand     = isAeldariBranch(system.race);
    context.showWorldOrigin     = context.showCraftworld;
    if (need("notes")) {
      context.masqueOptions            = buildMasqueOptions(system.harlequinMasque || "");
      context.selectedMasque           = getMasque(system.harlequinMasque || "");
      context.harlequinRoleMaskOptions = buildHarlequinRoleMaskOptions(system.harlequinRoleMask || "");
      context.harlequinRoleMaskObj     = getHarlequinRoleMask(system.harlequinRoleMask || "");
      context.worldOptions             = buildWorldSelectOptions(system.world || "");
      context.bandOptions              = buildBandSelectOptions(system.band || "");
      context.selectedWorld            = getWorld(system.world || "");
      context.selectedBand             = getBand(system.band || "");
      context.drukhariFactionOptions   = buildDrukhariFactionOptions(system.drukhariFaction || "");
      context.selectedDrukhariFaction  = getDrukhariFaction(system.drukhariFaction || "");
      context.drukhariDistrictOptions  = buildDrukhariDistrictOptions(system.drukhariDistrict || "");
      context.selectedDrukhariDistrict = getDrukhariDistrict(system.drukhariDistrict || "");
      context.exoditeWorldOptions      = buildExoditeWorldOptions(system.exoditeWorld || "");
      context.exoditeWorldObj          = getExoditeWorld(system.exoditeWorld || "standard");
    }

    // Телосложение: набор PNG-масок фигуры на вкладке «ТЕЛО» / «ЗАПИСИ».
    if (need("notes") || need("effects")) {
      context.bodyTypes = Object.entries(BODY_TYPES).map(([key, label]) =>
        ({ key, label, selected: (system.bodyType || "male") === key }));
    }

    // ── Одержимый (DoomBC_Core 129-132): синергия хоста и Двойного Духа ──────
    context.isHeretic = system.alignment === "heretic";
    // ── Очки Бесчестия (корбук 438): доступны Хаоситам ─────────────────────
    // Лоялист (Книга Трона, гл. I): та же полоса — Очки Судьбы по ступеням Влияния, Добродетель вместо Бога.
    if (this._infamyLoyal && this._infamyEnabled) {
      const ip = Math.max(0, Number(foundry.utils.getProperty(this.actor, this._infamyPath)) || 0);
      context.infamy = infamyContext(this.actor, this._infamyKey,
        { ip, ipMax: this._infamyMax, showCounter: this._infamyShowCounter, loyal: true });
      context.infamy.loyalDeath = true;
    }
    context.isGM = game.user.isGM;
    context.fateLoyalAuto = this._infamyLoyal;
    // Двигатель элитки Книги Трона (гл. III) — карточка вверху «Способностей».
    if (this.actor.type === "character" && need("abilities")) context.loyalEngine = engineContext(this.actor);
    if (context.isHeretic && this._infamyEnabled) {
      const ip = Math.max(0, Number(foundry.utils.getProperty(this.actor, this._infamyPath)) || 0);
      context.infamy = infamyContext(this.actor, this._infamyKey,
        { ip, ipMax: this._infamyMax, showCounter: this._infamyShowCounter });
      context.chaosPatron = chaosPatronMeta(this._infamyKey);
      context.chaosPatrons = CHAOS_PATRONS.map(p => ({ ...p, selected: p.key === this._infamyKey }));
      // Селектор Бога в ЗАПИСЯХ — только там, где патрон не выбирается иначе.
      // У Демон-Принца патрон = «Патрон» в шапке (allegiance) → селектор скрыт.
      context.showPatronPicker = this._showPatronPicker;
    }
    // Друкхари (Очки Боли) и Иннари (Мёртвое Могущество): интерактивная полоса трат.
    if (this.actor.type === "character" && system.race === "drukhari") {
      context.infamy = painContext(this.actor);
    } else if (this.actor.type === "character" && system.race === "ynnari") {
      context.infamy = deadMightContext(this.actor);
    }
    // ── Добродетель Императора (Книга Трона, гл. I) — вкладки «Записи» / «Вера» ──
    if (system.alignment === "loyalist" && this.actor.type === "character" && !AELDARI_NO_VIRTUE.has(system.race) && (need("notes") || need("faith"))) {
      context.showVirtuePicker = true;
      context.loyalVirtues = LOYAL_VIRTUES.map(v => ({ ...v, selected: v.key === system.virtue }));
      context.loyalVirtue = loyalVirtueByKey(system.virtue);
      context.saint = saintContext(this.actor);
      // Книга Трона, гл. VII: Знаки Скверны по Порче.
      const cor = Number(system.corruption?.value) || 0;
      context.loyalSigns = LOYAL_SIGNS.map(s => ({ ...s, on: cor >= s.cor }));
      context.loyalCor = cor;
      // Книга Трона, гл. II: Мировоззрение, Происхождение, Собственность Бога.
      context.loyalMindsets = Object.entries(MINDSETS).map(([k, m]) => ({ key: k, ...m, selected: system.loyalMindset === k }));
      context.loyalOrigins = LOYALIST_ORIGINS.map(o => ({ ...o, selected: system.loyalOrigin === o.name }));
      context.loyalOrigin = originByKey(system.loyalOrigin);
      const aKind = affilKindFor(system.archetype || "");
      if (aKind) {
        const curName = String(system.loyalAffil || "").split(":").slice(1).join(":");
        context.loyalAffil = { kind: aKind, label: AFFILIATIONS[aKind].label, entry: affilEntry(aKind, curName),
          options: AFFILIATIONS[aKind].list.map(e => ({ name: e.name, selected: e.name === curName })) };
      }
      const owner = godOwner(this.actor);
      if (owner) {
        const claim = claimOf(this.actor);
        context.godProperty = { god: { khorne: "Кхорн", nurgle: "Нургл", slaanesh: "Слаанеш", tzeentch: "Тзинч" }[owner], claim,
          pips: Array.from({ length: 10 }, (_, i) => ({ on: i < claim, n: i + 1 })) };
      }
    }
    context.canRedeem = this.actor.type === "character" && system.alignment !== "loyalist" && !AELDARI_NO_VIRTUE.has(system.race);
    // ── Liber Noctis: вкладка НОЧЬ (рисуется лениво при переходе) ──
    context.nightTab = nightTabFor(this.actor);
    // ── Гемункул: путь возвышения (стадии 0–5) и таблицы трейтов ──────────
    context.isHaemonculus = isHaemonculus(this.actor);
    if (context.isHaemonculus && need("haemonculus")) context.haem = this._haemContext();

    context.possessed = context.isHeretic && !!system.possessed;
    if (context.possessed) {
      const p    = system.possession || {};
      const meta = twinSpiritMeta(p.demon || "katart");
      if (!need("possession")) {
        // Для цвета иконки вкладки в шапке достаточно meta.
        context.possession = { meta };
      } else {
        const cor  = system.corruption?.value ?? 0;
        const infB = system.characteristics?.inf?.bonus ?? 0;
        const corB = Math.floor(cor / 10);
        const prof = manifestProfile(cor);
        const sym  = Math.max(0, Math.min(5, Number(p.symbiosis) || 0));
        const symLimit = Math.max(0, Math.min(5, Math.floor(Math.min(cor, (system.characteristics?.inf?.total ?? 0)) / 15)));
        const wbDemon = Math.floor((p.demonWounds?.max ?? 0) / 10);
        const activeGiftNames = this.actor.items
          .filter(i => i.type === "talent" && i.name.startsWith("Дар: "))
          .map(i => i.name.replace(/^Дар:\s*/, ""));
        const activeGiftSet = new Set(activeGiftNames);
        context.possession = {
          p, meta, cor, prof, sym, symLimit,
          demonOptions: TWIN_SPIRIT_DEMONS.map(d => ({ key: d.key, label: d.label, godLabel: (twinSpiritMeta(d.key).godLabel), selected: d.key === (p.demon || "katart") })),
          symOptions: [0,1,2,3,4,5].map(n => ({ n, selected: n === sym })),
          symPips: [1,2,3,4,5].map(n => ({ on: n <= sym, over: n > symLimit })),
          socialBonus: sym * 10,
          hostWBonus:  sym * 5,
          controlHours: Math.max(1, 10 - wbDemon),
          naturalArmour: corB,
          regen: Math.ceil(corB / 2),
          demonWShield: `1-${p.demonWounds?.max ?? 0}`,
          giftGroups: _groupGifts(activeGiftSet),
          talents: POSSESSION_TALENTS.filter(t => t.god === "Неделимый" || t.god === meta.godLabel),
          greaterPossessed: !!p.greaterPossessed,
          manifested: !!p.manifested,
          applied: (system.possessionActive?.applied) || [],
          activeGiftCount: activeGiftNames.length,
          giftLimit: prof.gifts,
          giftsOver: activeGiftNames.length > prof.gifts,
          runeSeed: (p.demon || "katart").length * 7 % 12
        };
      }
    }

    const _charApts = charAptitudeSet(system.aptitudes);
    context.chars = Object.entries(CHARACTERISTICS).map(([key, meta]) => ({
      key,
      // Категория цены по склонностям (стр. 24) — для подсветки в «Развитии».
      aptCat:       aptitudeCat(_charApts, CHAR_APTITUDES[key] || []),
      label:        _charLabel(key, system.alignment),
      abbr:         meta.abbr,
      base:         system.characteristics[key]?.base         ?? 0,
      advance:      system.characteristics[key]?.advance      ?? 0,
      supernatural: system.characteristics[key]?.supernatural ?? 0,
      improvement:  system.characteristics[key]?.improvement  ?? "none",
      grantedImp:   system.characteristics[key]?.grantedImp   ?? "none",
      // Помечено ли улучшение как выданное архетипом/расой (кнопка ★).
      isGranted:   (system.characteristics[key]?.grantedImp ?? "none") !== "none",
      total:        system.characteristics[key]?.total        ?? 0,
      bonus:        system.characteristics[key]?.bonus        ?? 0,
      cost:         system.characteristics[key]?.cost         ?? 0,
      charDamage:   system.charDamage?.[key]                  ?? 0
    }));

    context.absorption = system.absorption || {
      head: 0, body: 0, leftArm: 0, rightArm: 0,
      leftLeg: 0, rightLeg: 0, toughnessBonus: 0,
      armorOnly: { head:0, body:0, leftArm:0, rightArm:0, leftLeg:0, rightLeg:0 }
    };

    context.fateLabel = fateTerm(system).plural;

    // Свёрнутое досье (запоминается на клиенте для всех листов персонажей).
    try { context.headMin = localStorage.getItem("wh-cog-head-min") === "1"; } catch (e) { context.headMin = false; }
    // ── Досье (шапка когитатора): номер, штрих-код, штамп благонадёжности ──
    {
      const id = String(this.actor.id || "0000000000000000").toUpperCase();
      const align = context.isAeldari ? "xenos" : (system.alignment || "loyalist");
      const STAMP = {
        loyalist: ["ЧИСТ", "Благонадёжен. Проверено Ордосом."],
        renegade: ["ПОД НАДЗОРОМ", "Ренегат. Подлежит наблюдению."],
        heretic:  ["EXCOMMUNICATE", "Excommunicate Traitoris — отлучён от Империума."],
        xenos:    ["КСЕНОС", "Ксенос. Доступ ограничен."]
      }[align] || ["ЧИСТ", ""];
      const CREST = { loyalist: "Аквила Империума", renegade: "Расколотая Аквила", heretic: "Звезда Хаоса", xenos: "Руна Аэльдари" };
      const bars = [];
      for (let i = 0; i < 34; i++) bars.push(1 + (id.charCodeAt(i % id.length) * (i + 3)) % 3);
      context.dossier = {
        align,
        number: `${id.slice(0, 3)}-${id.slice(3, 7)}-${id.slice(7, 9)}`,
        pict: `0x${id.slice(-4)}`,
        bars,
        stamp: STAMP[0], stampTitle: STAMP[1],
        crestTitle: CREST[align] || "",
        // Ксенос — досье Инквизиции на чужака, а не имперский послужной список.
        tag: align === "xenos" ? "ДОСЬЕ ОРДО КСЕНОС" : "ДОСЬЕ АДЕПТУС"
      };
    }

    const tb = system.characteristics?.t?.bonus ?? 0;
    const wb = system.characteristics?.wp?.bonus ?? 0;
    const fatigueThreshold = tb + wb;
    context.fatigueThreshold = fatigueThreshold;
    context.fatigueValue     = system.fatigue?.value ?? 0;
    context.fatigueMax       = system.fatigue?.max   ?? fatigueThreshold;

    // ── «Тело»: выноски, био-скан и сетка состояний (только для вкладки Тело) ──
    if (need("effects")) {
      const ab = context.absorption, ao = ab.armorOnly || {};
      const LOC = [
        { key: "head",     label: "Голова",  side: "l", ty: 10, ax: 50, ay: 13 },
        { key: "rightArm", label: "П. рука", side: "l", ty: 42, ax: 33, ay: 40 },
        { key: "rightLeg", label: "П. нога", side: "l", ty: 76, ax: 45, ay: 79 },
        { key: "body",     label: "Торс",    side: "r", ty: 24, ax: 52, ay: 32 },
        { key: "leftArm",  label: "Л. рука", side: "r", ty: 50, ax: 67, ay: 40 },
        { key: "leftLeg",  label: "Л. нога", side: "r", ty: 76, ax: 55, ay: 79 }
      ];
      context.bodyLoc = LOC.map(l => ({
        ...l, ap: ao[l.key] ?? 0, abs: ab[l.key] ?? 0,
        tx: l.side === "l" ? 15 : 85, mx: l.side === "l" ? 22 : 78
      }));

      const installed = this.actor.items.filter(i => i.type === "implant" && i.getFlag("warhammer-dbc", "installed"));
      const raw = installed.map(i => {
        const side = i.getFlag("warhammer-dbc", "bodySide");
        return { id: i.id, name: i.name, category: i.system.category || "cybernetic",
                 installed: i.system.installed || "", side: side === "left" || side === "right" ? side : undefined };
      });
      context.bioscan = buildBioscan({ uid: this.actor.id, implants: raw, absorption: context.absorption || {},
        bodyType: system.bodyType || "male", mechMark: !!context.body?.mechMark });

      const HINT = {
        bleeding:       "Конец Хода: d10 (−1 за Обескровливание); 1–5 → +1 Обескровливание, 0 и ниже → смерть. Остановить: Medicae−10 (жгут +40).",
        haemorrhaging:  "За уровень: −1 к тестам смерти от Кровотечения, −5 к тестам T. Больше 5 (у Астартес 10) — раз в минуту тест W или обморок.",
        stunned:        "Нет Действий и Реакций; все атаки по цели +20. Число — раунды.",
        fatigued:       "−10 ко всем тестам, кроме T и Inf. На пороге T.b + W.b — потеря сознания.",
        poisoned:       "Предел Крит. Провала снижен на 10 для всех тестов, кроме T, Inf и Cor.",
        prone:          "WS и Уклонение −20, Stealth +20, SPD ×½, нет Бега и Натиска. Стрельба по цели −20, рукопашная +20.",
        unconscious:    "Беспомощен: рукопашные атаки и выстрелы в упор — авто-попадание и урон ×2; стрельба +30.",
        blinded:        "Авто-провал BS, −30 к WS и тестам зрения; все атаки по нему для него Незримые.",
        deafened:       "Авто-провал тестов слуха, −30 к устным социальным тестам и Командованию.",
        burning:        "Конец Хода: 1d10 E(Fl) без брони и Усталость. Начало Хода: тест W или паника. Потушить себя: A−20.",
        radiation:      "Лучевая болезнь: 1 урона в T каждые 8 часов; лечение — 20 Успехов Medicae−30 (раз в сутки).",
        hallucinogenic: "Галлюцинации: 1d10 по таблице Hallucinogenic на число раундов.",
        pinned:         "Подавлен: в укрытии — одно ОД и BS −20; вне укрытия — все действия на поиск укрытия. Конец Хода — тест W.",
        crippling:      "Калечение (X): урон X каждый Ход, когда тратит оба ОД на физические действия. Снимается медпомощью.",
        addicted:       "Зависимость: периодические тесты срыва (см. препарат)."
      };
      const conds = system.conditions || {};
      context.conditionGrid = Object.entries(CONDITIONS_DEF).map(([key, d]) => ({
        key, label: d.label, svg: d.svg, color: d.color, hasLevel: !!d.hasLevel,
        level: d.levelField ? (conds[d.levelField] ?? 0) : 0,
        on: !!conds[key], hint: HINT[key] || d.label
      }));
      if (context.body) {
        context.body.mindCount = (context.mentalDisorders?.length || 0) + (context.addictions?.length || 0);
        context.body.mutCount  = (context.abilityMutations?.length || 0) + (context.godGifts?.length || 0);
      }
    }

    // Доп. AP против типов урона (от модификаций брони) — строка для боя
    const vs = system.absorption?.vsType || {};
    const vsLabels = { energy: "Энерг.", impact: "Удар.", rending: "Реж.", blast: "Взрыв." };
    context.armorVsTypeStr = Object.entries(vsLabels)
      .filter(([k]) => (vs[k] || 0) !== 0)
      .map(([k, l]) => `${l} +${vs[k]}`)
      .join(" · ");

    if (need("combat")) {
      context.combatHitScan = resolveHitScan(this.actor);
    }

    return context;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ── ВСПОМОГАТЕЛЬНЫЕ МЕТОДЫ
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Штраф усталости для броска.
   * Освобождены: T, Inf, Cog
   */
  _getFatiguePenalty(charKey) {
    // Стр. 43: штраф −10 на все тесты, кроме T, Inf и Cor (cog/pf — не тесты характеристик).
    const fatigueExempt = ["t", "inf", "cor", "cog", "pf"];
    const fat = this.actor.system.fatigue?.value ?? 0;
    if (fat < 1) return 0;
    const k = (charKey ?? "").toLowerCase();
    if (fatigueExempt.includes(k)) return 0;
    // Таланты (стр. 67): Tireless — без штрафа на не-Ментальные (физические) тесты;
    // Mental Fortitude — без штрафов, пока Усталость не выше W.b;
    // Liber Noctis (Feast of Fear): при Ужасе сцены 6+ — без штрафов Усталости.
    const rules = talentFatigueRules(this.actor);
    if (rules.has("tireless") && ["ws", "bs", "s", "ag"].includes(k)) return 0;
    if (rules.has("mentalFortitude") && fat <= (this.actor.system.characteristics?.wp?.bonus ?? 0)) return 0;
    if ((canvas?.scene?.getFlag("warhammer-dbc", "night")?.terror || 0) >= 6 + (Number(canvas?.scene?.getFlag("warhammer-dbc", "night")?.shift) || 0)
      && this.actor.items?.some(i => i.type === "talent" && /^Feast of Fear\b/i.test(i.name))) return 0;
    return -10;
  }

  /**
   * Определяет актора-цель для «Применить на другом».
   * Приоритет: нацеленные токены (target), иначе выделенные (controlled).
   * Токены самого применяющего исключаются. Требуется ровно одна цель.
   */
  _resolveOtherTargetActor() {
    const targets = [...(game.user.targets ?? [])];
    let candidates = targets.length ? targets : [...(canvas.tokens?.controlled ?? [])];
    candidates = candidates.filter(t => {
      const a = t.actor ?? t.document?.actor;
      return a && a.id !== this.actor.id;
    });

    if (candidates.length === 0) {
      ui.notifications.warn("🎯 Нацельтесь на токен цели (или выделите его), чтобы применить препарат на другом.");
      return null;
    }
    if (candidates.length > 1) {
      ui.notifications.warn("🎯 Выберите ровно одну цель (один нацеленный/выделенный токен).");
      return null;
    }
    const actor = candidates[0].actor ?? candidates[0].document?.actor;
    if (!actor) {
      ui.notifications.warn("Не удалось определить актора цели.");
      return null;
    }
    return actor;
  }

  // Модификаторы характеристик от препаратов теперь применяются централизованно
  // в WarhammerActor.prepareDerivedData() — они уже входят в char.total, поэтому
  // отдельно в бросках их прибавлять НЕ нужно (иначе двойной учёт).

  /**
   * Навешивает на корень листа классы темы: раса / мировоззрение / класс.
   * Используется CSS для акцентов и баннера (wh-align-*, wh-race-*, wh-class-*).
   */
  _applyThemeClasses() {
    const root = this.element;                      // V2: HTMLElement окна
    if (!root?.classList) return;
    const sys = this.actor.system;
    const cls = sys.isTechpriest ? "techpriest" : (sys.isPsyker ? "psyker" : "adept");
    for (const c of [...root.classList]) if (/^wh-(align|race|class|god)-/.test(c) || c === "wh-themed") root.classList.remove(c);
    // Облик листа персонажа задаёт только тема интерфейса (module/ui/themes.mjs): бог, раса и
    // мировоззрение персонажа больше не перекрашивают окно. Палитру Бога сохраняют демоны.
    if (this.actor.type === "character") return;
    root.classList.add(`wh-align-${sys.alignment || "loyalist"}`, `wh-race-${sys.race || "none"}`, `wh-class-${cls}`);
    // Палитра Бога на всё окно (styles/cog/cog-chaos.css): демон/принц — покровитель, Хаосит — патрон.
    const god = ["daemon", "demonPrince"].includes(this.actor.type) ? (sys.allegiance || "undivided")
      : (sys.alignment === "heretic" ? (sys.patronGod || "undivided") : "");
    if (god) root.classList.add(`wh-god-${god}`);
    // Расовая палитра ксеносов (styles/cog/cog-xenos.css); люди и Астартес — имперская зелень.
    if (god || XENO_THEMES.has(sys.race)) root.classList.add("wh-themed");
  }

  // ── Очки Бесчестия (корбук 438) — переопределяется листом Демон-Принца ────
  // Хаосит: пул = поле «Очки Бесчестья» в шапке (system.fate), счётчик в полосе
  // скрыт; тема/сигил — по выбранному Богу-покровителю (system.patronGod).
  get _infamyEnabled() { return true; }
  get _showPatronPicker() { return true; }   // Демон-Принц переопределяет на false (патрон в шапке)
  get _infamyPath() { return "system.fate.value"; }
  get _infamyMax()  { return Math.max(0, Number(this.actor.system.fate?.max) || 0); }
  get _infamyShowCounter() { return false; }
  /** Лоялист-персонаж (кроме Аэльдари без Добродетели): Очки Судьбы Книги Трона. */
  get _infamyLoyal() { const s = this.actor.system; return this.actor.type === "character" && s.alignment === "loyalist" && !AELDARI_NO_VIRTUE.has(s.race); }
  get _infamyKey()  { return this._infamyLoyal ? (VIRTUE_MIRROR[this.actor.system.virtue] || "undivided") : (this.actor.system.patronGod || "undivided"); }
  _infamyMeta() {
    if (this._infamyLoyal) { const v = loyalVirtueByKey(this.actor.system.virtue) || loyalVirtueByKey("faith"); return { gc: v.color, gc2: v.gc2, sigil: v.sigil }; }
    const p = chaosPatronMeta(this._infamyKey); return { gc: p.color, gc2: p.gc2, sigil: p.sigil };
  }
  _ipChange(delta)  {
    if (this.actor.type === "character" && this.actor.system.race === "ynnari") {
      return changeInfamy(this.actor, "system.deadMight.value", Number(this.actor.system.deadMight?.max) || 0, delta);
    }
    return changeInfamy(this.actor, this._infamyPath, this._infamyMax, delta);
  }
  async _ipRestore() {
    if (this.actor.getFlag("warhammer-dbc", "saintFreeMiracles")) await this.actor.unsetFlag("warhammer-dbc", "saintFreeMiracles");
    if (this.actor.type === "character" && this.actor.system.race === "ynnari") {
      return restoreInfamy(this.actor, "system.deadMight.value", Number(this.actor.system.deadMight?.max) || 0, { gc: "#b57aff", gc2: "#4b1f6e", sigil: "" }, { loyal: false });
    }
    return restoreInfamy(this.actor, this._infamyPath, this._infamyMax, this._infamyMeta(), { loyal: this._infamyLoyal });
  }
  _ipSpend(key)     {
    if (this.actor.type === "character" && this.actor.system.race === "drukhari") return spendPain(this.actor, key);
    if (this.actor.type === "character" && this.actor.system.race === "ynnari")   return spendDeadMight(this.actor, key);
    return spendInfamy(this.actor, key, { godKey: this._infamyKey, ipFullPath: this._infamyPath, ipMax: this._infamyMax, meta: this._infamyMeta(), loyal: this._infamyLoyal });
  }

  // ── Точечная достройка ленивой вкладки на месте (без перерисовки всего листа) ─
  async _hydrateLazyTab(pane, tab) {
    if (!pane || pane.dataset.hydrating || this.actor.type !== "character") {
      if (this.actor.type !== "character") this.render({ force: true });
      return;
    }
    const tpl = `systems/warhammer-dbc/templates/actor/parts/tab-${tab}.hbs`;
    pane.dataset.hydrating = "1";
    try {
      await ensureActorTabTemplate(tab);
      const ctx = this.getData({ onlyTab: tab });
      const htmlStr = await foundry.applications.handlebars.renderTemplate(tpl, ctx);
      if (!pane.isConnected) return;
      const tmp = document.createElement("template");
      tmp.innerHTML = htmlStr.trim();
      const next = tmp.content.firstElementChild;
      if (!next) { this.render({ force: true }); return; }
      if (this._legacyTabs?.primary === tab) next.classList.add("active");
      pane.replaceWith(next);
      this._bindTabListeners(wrapLegacyDom(next), tab);
      if (!this.isEditable) {
        const SAFE_VIEW_SEL = ".panel-title, [data-fold], [data-disc-f], .abx-q, .abx-kind, .abx-tier, .abx-autof, .abx-grp, .abx-group-h, .abx-open, .abx-chat, .gx-chip, .gx-search-q, .gx-eq-toggle, .stx-skill-q, .stx-trained-toggle, .gear-mods-toggle, .cbx-subtab, .bcx-subtab, .haem-step-head";
        next.querySelectorAll("input, select, textarea, button").forEach(el => {
          if (el.matches(SAFE_VIEW_SEL)) return;
          el.disabled = true;
        });
      }
    } catch (e) {
      console.error(`Warhammer DBC | Ленивая вкладка «${tab}»:`, e);
      delete pane.dataset.hydrating;
      this.render({ force: true });
    }
  }

  /** Вкладка НОЧЬ (Liber Noctis) строится только когда на неё реально зашли. */
  _mountNightTab(root) {
    const nlRoot = (root instanceof HTMLElement ? root : root?.[0])?.querySelector?.(".nlt-root");
    if (!nlRoot || nlRoot.dataset.nlMounted) return;
    nlRoot.dataset.nlMounted = "1";
    this._nightTabRendered = true;
    import("../nightlords/tab.mjs")
      .then(m => { if (nlRoot.isConnected) return m.renderNightTab(this, nlRoot); })
      .catch(e => { delete nlRoot.dataset.nlMounted; console.error("warhammer-dbc | вкладка НОЧЬ", e); });
  }

  _onLegacyTabChange(tab, group) {
    if (group === "primary" && tab === "night") this._mountNightTab(this.element);
  }

  // ── Слушатели ─────────────────────────────────────────────────────────────

  activateListeners(html) {
    requestAnimationFrame(() => { this._restoreScrollPositions(); });
    super.activateListeners(html);

    // Вкладка НОЧЬ: если уже открыта — рисуем сразу, иначе при первом клике на вкладку.
    if (this._legacyTabs?.primary === "night") this._mountNightTab(html);

    // Очки Бесчестия (общая полоса infamy-strip)
    if (this.isEditable) {
      html.find(".dp-ip-minus").click(() => this._ipChange(-1));
      html.find(".dp-ip-plus").click(() => this._ipChange(+1));
      html.find(".dp-ip-restore").click(() => this._ipRestore());
      html.find(".dp-ip-spend").click(ev => this._ipSpend(ev.currentTarget.dataset.ability));
    }

    // ── Визуальная темизация листа по расе / мировоззрению / классу ─────────
    this._applyThemeClasses();
    this._bindTabListeners(html);
  }

  _cleanupNavEye() {
    if (this._navEyeCancel) {
      this._navEyeCancel();
      this._navEyeCancel = null;
    }
    if (this._navEyeHandler) {
      const target = this._navEyeTarget || (this.element instanceof HTMLElement ? this.element : null);
      target?.removeEventListener("mousemove", this._navEyeHandler);
      this._navEyeHandler = null;
      this._navEyeTarget = null;
    }
  }

  close(options) {
    this._cleanupNavEye();
    return super.close(options);
  }

  _onClose(options) {
    this._cleanupNavEye();
    super._onClose?.(options);
  }

  /** Слушатели содержимого вкладок (вызывается и при полном рендере, и для одной ленивой вкладки). */
  _bindTabListeners(html, onlyTab = null) {
    const has = (t) => !onlyTab || onlyTab === t;

    // ── Вкладка ГЕМУНКУЛ: раскрытие описаний ступеней (только чтение) ──────
    if (has("haemonculus")) {
      html.find(".haem-step-head").click(ev => {
        const step = ev.currentTarget.closest(".haem-step");
        const body = step.querySelector(".haem-step-body");
        const show = body.style.display === "none";
        body.style.display = show ? "" : "none";
        step.classList.toggle("is-expanded", show);
      });
    }

    // ── Третий Глаз навигатора: зрачок следит за курсором ──────────────────
    const eyeMove = has("nav") ? html.find(".nav-eye-move")[0] : null;
    const eyeSvg  = has("nav") ? html.find(".nav-eye")[0] : null;
    if (eyeMove && eyeSvg) {
      const rootEl = this.element instanceof HTMLElement ? this.element : html[0];
      const MAX = 11; // user-units (svg)
      let eyeRaf = 0, lastX = 0, lastY = 0;
      const isHidden = () => !eyeSvg.isConnected
        || !eyeSvg.closest(".tab.active")
        || eyeSvg.getBoundingClientRect().width === 0;
      const updateEye = () => {
        eyeRaf = 0;
        if (isHidden()) return;
        const r = eyeSvg.getBoundingClientRect();
        if (!r.width) return;
        let dx = (lastX - (r.left + r.width / 2)) / (r.width / 2);
        let dy = (lastY - (r.top + r.height / 2)) / (r.height / 2);
        const len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        eyeMove.style.transform = `translate(${(dx * MAX).toFixed(2)}px, ${(dy * MAX).toFixed(2)}px)`;
      };
      const onEye = (ev) => {
        if (isHidden()) return;
        lastX = ev.clientX; lastY = ev.clientY;
        if (!eyeRaf) eyeRaf = requestAnimationFrame(updateEye);
      };
      this._cleanupNavEye();
      this._navEyeHandler = onEye;
      this._navEyeTarget = rootEl;
      this._navEyeCancel = () => { if (eyeRaf) { cancelAnimationFrame(eyeRaf); eyeRaf = 0; } };
      rootEl?.addEventListener("mousemove", onEye, { passive: true });
    }

    // ── Бой: свернуть/развернуть Стойки и Приёмы (без ре-рендера) ──────────
    if (has("combat")) {
      html.find(".combat-collapse-head[data-collapse]").on("click", ev => {
        const key = ev.currentTarget.dataset.collapse;
        if (!this._combatCollapse) this._combatCollapse = {};
        this._combatCollapse[key] = !this._combatCollapse[key];
        ev.currentTarget.closest(".combat-collapsible")?.classList.toggle("collapsed", this._combatCollapse[key]);
      });
    }

    // ── Снаряжение: свернуть/развернуть категорию (без ре-рендера) ─────────
    if (has("gear")) {
      html.find(".gear-cat-head[data-gear-cat]").on("click", ev => {
        if (ev.target.closest("button, select, input, a")) return;
        const key = ev.currentTarget.dataset.gearCat;
        if (!this._gearCollapse) this._gearCollapse = {};
        this._gearCollapse[key] = !this._gearCollapse[key];
        ev.currentTarget.closest(".gear-cat")?.classList.toggle("collapsed", this._gearCollapse[key]);
      });

      // ── Снаряжение: свернуть/развернуть улучшения под носителем ──────────────
      if (!this._gearHostCollapse) this._gearHostCollapse = new Set();
      for (const hid of this._gearHostCollapse) this._applyGearHostCollapse(html, hid);
      html.find(".gear-mods-toggle[data-host-id]").on("click", ev => {
        ev.preventDefault(); ev.stopPropagation();
        const hid = ev.currentTarget.dataset.hostId;
        if (this._gearHostCollapse.has(hid)) this._gearHostCollapse.delete(hid);
        else this._gearHostCollapse.add(hid);
        this._applyGearHostCollapse(html, hid);
      });
    }

    // ── Драг предметов из листа (напр. оружие → «Осквернение» в Завесе) ─────
    if (!onlyTab || !["stats", "advance", "notes", "haemonculus", "possession"].includes(onlyTab)) {
      html.find(".item-row[data-item-id]").each((i, el) => {
        const id = el.dataset.itemId;
        const item = this.actor.items.get(id);
        if (!item) return;
        el.setAttribute("draggable", "true");
        el.addEventListener("dragstart", ev => {
          ev.stopPropagation();
          ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: item.uuid }));
          ev.dataTransfer.effectAllowed = "copy";
        });
      });
    }

    // Немутирующие UI-контролы (кодекс, фильтры, подвкладки, сворачиваемые панели) —
    // работают для наблюдателей и для всех ленивых вкладок.
    if (!onlyTab || ["stats", "combat", "effects", "abilities", "gear", "psy", "tech", "nav", "advance", "notes", "faith", "haemonculus", "possession"].includes(onlyTab)) {
      bindConditionsUI.call(this, html);
    }

    if (!this.isEditable) return;

    // Выбор Элитного архетипа: список фильтруется по расе персонажа, но поле
    // остаётся текстовым — свой архетип можно просто вписать руками.
    if (has("abilities") || has("notes")) {
      html.find(".elite-pick-btn").click(() => this._showElitePicker(wrapLegacyDom(this.element)));
    }

    // ── Вкладка ГЕМУНКУЛ (мутирующие кнопки) ──────────────────────────────
    if (has("haemonculus")) {
      html.find(".haem-advance-btn").click(() => this._haemStep(1));
      html.find(".haem-descend-btn").click(() => this._haemStep(-1));
      html.find(".haem-toggle-btn").click(ev => {
        const d = ev.currentTarget.dataset;
        this._haemToggleTrait(d.kind, d.key);
      });
      html.find(".haem-rank-btn").click(ev => {
        const d = ev.currentTarget.dataset;
        this._haemRank(d.kind, d.key, Number(d.delta));
      });
    }

    if (has("abilities")) wireEngine(html, this.actor);

    // Привязки по темам — module/sheets/character/listeners/*.mjs (при ленивой достройке
    // одной вкладки запускаем только нужные ей биндеры, без 192 пустых .find()).
    if (!onlyTab || onlyTab !== "haemonculus") bindGeneral.call(this, html);
    if (!onlyTab || ["stats", "combat", "effects", "abilities", "gear", "advance", "notes"].includes(onlyTab)) {
      bindAdvance.call(this, html);
    }
    if (has("abilities")) bindPaths.call(this, html);
    if (!onlyTab || ["abilities", "advance", "combat", "faith", "gear", "nav", "psy", "tech"].includes(onlyTab)) {
      bindPowers.call(this, html);
    }
    if (!onlyTab || ["abilities", "combat", "effects", "faith", "gear", "nav", "psy", "tech"].includes(onlyTab)) {
      bindItems.call(this, html);
    }
    if (!onlyTab || ["combat", "effects", "possession"].includes(onlyTab)) {
      bindConditions.call(this, html);
    }
    if (has("combat")) bindCombat.call(this, html);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ── МЕХАНИКА УСТАЛОСТИ
  // ══════════════════════════════════════════════════════════════════════════

  async _triggerAfterEffect(item) {
    const sys = item.system;
    if (!sys.hasAfterEffect) return;

    const actor = this.actor;
    const fx    = sys.afterEffectSpecial || {};

    // ── Применяем эффекты пост-эффекта ───────────────────────────────────
    const actorUpdates = {};

    // Снять кровотечение
    if (fx.removesBleedingLevels > 0) {
      const cur    = actor.system.conditions?.bleedingLevel || 0;
      const newVal = Math.max(0, cur - fx.removesBleedingLevels);
      actorUpdates["system.conditions.bleedingLevel"] = newVal;
      actorUpdates["system.conditions.bleeding"]      = newVal > 0;
    }

    // Снять усталость
    if (fx.removesFatigueLevels > 0) {
      const cur    = actor.system.conditions?.fatiguedLevel || 0;
      const newVal = Math.max(0, cur - fx.removesFatigueLevels);
      actorUpdates["system.conditions.fatiguedLevel"] = newVal;
      actorUpdates["system.conditions.fatigued"]      = newVal > 0;
      const fatVal = actor.system.fatigue?.value || 0;
      actorUpdates["system.fatigue.value"] = Math.max(0, fatVal - fx.removesFatigueLevels);
    }

    // Снять раны (ЛЕЧЕНИЕ: восстанавливаем здоровье)
    if (fx.removesWounds > 0) {
      Object.assign(actorUpdates, _computeWoundHealing(actor.system, fx.removesWounds));
    }

    // Наложить состояние
    if (fx.grantsCondition) {
      const condDef    = CONDITIONS_DEF[fx.grantsCondition];
      const lvlToGrant = fx.grantsConditionLevel ?? 1;
      actorUpdates[`system.conditions.${fx.grantsCondition}`] = true;
      if (condDef?.hasLevel && condDef.levelField) {
        const curLvl = actor.system.conditions?.[condDef.levelField] || 0;
        actorUpdates[`system.conditions.${condDef.levelField}`] = curLvl + lvlToGrant;
      }
      if (fx.grantsCondition === "fatigued") {
        const fatVal = actor.system.fatigue?.value || 0;
        actorUpdates["system.fatigue.value"] = fatVal + lvlToGrant;
      }
    }

    // Доп. (мульти-) эффекты пост-эффекта
    const extras = await _applyEffectExtras(actor, fx);
    Object.assign(actorUpdates, extras.updates);

    if (Object.keys(actorUpdates).length > 0) await actor.update(actorUpdates);

    // ── Урон в характеристику (бросается ОДИН раз при запуске пост-эффекта) ──
    // Результат сохраняется в activeEffect и, пока пост-эффект активен,
    // автоматически вычитается из характеристики в prepareDerivedData.
    const cd = sys.afterEffectCharDamage || {};
    let charDamageStat   = "";
    let charDamageAmount = 0;
    let charDamageRoll   = null;
    let charDamageDiceStr = "";
    if (cd.stat && cd.formula) {
      const chars = actor.system.characteristics;
      const resolved = resolveCharFormula(cd.formula, chars, actor.system.corruptionBonus ?? 0);
      try {
        charDamageRoll   = await new Roll(resolved).evaluate();
        charDamageAmount = Math.max(0, charDamageRoll.total);
        charDamageStat   = cd.stat;
        if (charDamageRoll.terms) {
          const parts = [];
          for (const term of charDamageRoll.terms) {
            if (term.results) {
              const s = term.results.filter(r => r.active).reduce((a, r) => a + r.result, 0);
              parts.push(`[${s}]`);
            } else if (term.operator !== undefined) parts.push(term.operator);
            else if (term.number !== undefined)     parts.push(String(term.number));
          }
          charDamageDiceStr = parts.join("");
        }
      } catch(e) {
        ui.notifications.warn(`Не удалось бросить формулу урона в характеристику: ${cd.formula}`);
        console.error(e);
      }
    }

    // ── Переключаем флаг пост-эффекта ────────────────────────────────────
    // Препарат остаётся активным (isActive), но теперь применяются модификаторы
    // пост-эффекта. Счётчик раундов основного эффекта обнуляем.
    await item.update({
      "system.activeEffect.isActive":         true,
      "system.activeEffect.isAfterEffect":    true,
      "system.activeEffect.roundsRemaining":  0,
      "system.activeEffect.charDamageStat":   charDamageStat,
      "system.activeEffect.charDamageAmount": charDamageAmount
    });

    // ── Бросок формулы пост-эффекта (если задана) ────────────────────────
    const categoryIcon = {
      medicine: "💊", narcotic: "💉", poison: "☠️", elixir: "⚗️"
    }[sys.drugCategory] || "💊";

    let chatContent = `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("warn","#ffb84d")}Пост-эффект: ${categoryIcon} ${esc(item.name)}</div>`;

    // Модификаторы характеристик пост-эффекта
    const afterStatMods = sys.afterEffectStatMods || {};
    const afterModParts = [];
    for (const [k, v] of Object.entries(afterStatMods)) {
      if (v && v !== 0) afterModParts.push(`${k.toUpperCase()} ${v > 0 ? "+" : ""}${v}`);
    }
    if (afterModParts.length > 0) {
      chatContent += `<div class="roll-threshold">${rollIcon("chart","#8fd0ff")}Модификаторы: <b>${afterModParts.join(", ")}</b></div>`;
    }

    // Урон в характеристику
    if (charDamageStat && charDamageAmount > 0) {
      const lbl = CHARACTERISTICS[charDamageStat]?.abbr ?? charDamageStat.toUpperCase();
      chatContent += `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Урон в характеристику <b>${lbl}</b>: ${charDamageDiceStr ? `${charDamageDiceStr} = ` : ""}<b style="color:#ff7a6b;">−${charDamageAmount}</b> <span style="font-size:0.85em;color:var(--cog-phos-dim, #9fc2b0);">(действует, пока активен пост-эффект)</span></div>`;
    }

    // Доп. (мульти-) эффекты пост-эффекта
    for (const l of extras.lines)
      chatContent += `<div class="roll-threshold">${l}</div>`;

    // Текст пост-эффекта
    if (sys.afterEffect) {
      chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn","#ffb84d")}${sys.afterEffect}</span></div>`;
    }

    // Бросок урона пост-эффекта
    if (sys.afterEffectDice) {
      try {
        const chars = actor.system.characteristics;
        const resolvedFormula = resolveCharFormula(sys.afterEffectDice, chars, actor.system.corruptionBonus ?? 0);

        // Вся строка считается формулой (поддерживает «1d10 + W.b»)
        const formulaPart = resolvedFormula;
        const labelPart   = "";

        const roll = await new Roll(formulaPart).evaluate();

        // Строка с результатами кубиков
        let diceStr = formulaPart;
        if (roll.terms) {
          const parts = [];
          for (const term of roll.terms) {
            if (term.results) {
              const s = term.results.filter(r => r.active).reduce((a, r) => a + r.result, 0);
              parts.push(`[${s}]`);
            } else if (term.operator !== undefined) {
              parts.push(term.operator);
            } else if (term.number !== undefined) {
              parts.push(String(term.number));
            }
          }
          diceStr = parts.join("");
        }

        chatContent += `<div class="roll-threshold">
          ${rollIcon("dice","#6fe6ff")}Формула: <b>${sys.afterEffectDice}</b> → ${diceStr} =
          <b style="color:#ff7a6b;">${roll.total}</b>
          ${labelPart ? `<span style="color:var(--cog-brass-3, #e6c983);"> ${labelPart}</span>` : ""}
        </div>`;

        // Специальные эффекты пост-эффекта в чат
        if (fx.removesBleedingLevels > 0)
          chatContent += `<div class="roll-threshold">${rollIcon("blood","#ff6b6b")}Снято ур. Кровотечения: <b>${fx.removesBleedingLevels}</b></div>`;
        if (fx.removesFatigueLevels > 0)
          chatContent += `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Снято ур. Усталости: <b>${fx.removesFatigueLevels}</b></div>`;
        if (fx.removesWounds > 0)
          chatContent += `<div class="roll-threshold">${rollIcon("heart","#ff8a8a")}Снято Ран: <b>${fx.removesWounds}</b></div>`;
        if (fx.grantsCondition) {
          const lvl = fx.grantsConditionLevel ?? 1;
          chatContent += `<div class="roll-threshold">${rollIcon("warn","#ff6b6b")}Наложено${lvl > 1 ? ` ${lvl} ур.` : ""}: <b>${fx.grantsCondition}</b></div>`;
        }
        if (fx.customEffect)
          chatContent += `<div class="roll-threshold">${rollIcon("target","#8fd0ff")}${fx.customEffect}</div>`;

        chatContent += `</div>`;

        const rollMode = chatMode();
        const messageData = applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: chatContent,
          rolls:   [roll, ...(charDamageRoll ? [charDamageRoll] : []), ...extras.rolls],
          sound:   CONFIG.sounds.dice
        }, rollMode);
        await ChatMessage.create(messageData);

      } catch(e) {
        chatContent += `</div>`;
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: chatContent
        });
        ui.notifications.warn(`Не удалось бросить формулу пост-эффекта: ${sys.afterEffectDice}`);
        console.error(e);
      }
    } else {
      // Нет формулы урона — отправляем текст (с броском урона в характеристику, если был)
      if (fx.customEffect)
        chatContent += `<div class="roll-threshold">${rollIcon("target","#8fd0ff")}${fx.customEffect}</div>`;
      chatContent += `</div>`;
      const rollMode = chatMode();
      const postRolls = [...(charDamageRoll ? [charDamageRoll] : []), ...extras.rolls];
      const messageData = applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: chatContent,
        ...(postRolls.length ? { rolls: postRolls, sound: CONFIG.sounds.dice } : {})
      }, rollMode);
      await ChatMessage.create(messageData);
    }

    ui.notifications.info(`${item.name}: пост-эффект активирован.`);
  }
  // ── Бросок характеристики ─────────────────────────────────────────────────

}

applyMixins(WarhammerCharacterSheet, [PickerMixin, MutationMixin, SanityMixin, CreationMixin, EliteMixin, EliteBecomeMixin, FatigueMixin, AttackMixin, DialogMixin, RollMixin, HealingMixin, DrugMixin, PsyMixin, PowerMixin]);
