// module/apps/craft-workshop.mjs
// ════════════════════════════════════════════════════════════════════════
//  Мастерская: Крафт, Исследования и Биолаборатория (Warhammer DBC).
//  Синхронизирована между ГМом и игроками через module/apps/craft/store.mjs.
//  Декомпозирована в module/apps/craft/{store,bio-vm,project-vm}.mjs.
// ════════════════════════════════════════════════════════════════════════

import { CRAFT_CATEGORIES, CRAFT_MATERIALS } from "../constants/craft.mjs";
import { rollTest, testOpts } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { craftIcon } from "../constants/craft-icons.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { BIO_TEST_SKILLS, BIO_OUTCOMES, failQuality } from "../constants/bio-lab.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import { CRAFT_SUBTEMPLATES, ensureTemplates } from "../helpers/template-loader.mjs";
import { BIO_QLBL, resolveBioSkillBase, checkBioEntryReqs, buildBioCatalog, buildBioVM } from "./craft/bio-vm.mjs";
import { crafterChoices, resolveCraftProject, buildProjectVM } from "./craft/project-vm.mjs";
import {
  createCraftProjectTemplate,
  loadCraftProjects,
  upsertCraftProject,
  patchCraftProject,
  deleteCraftProject,
  registerCraftRefresher,
  unregisterCraftRefresher,
  canViewCraftActor,
  canControlCraftActor,
  canEditCraftProject
} from "./craft/store.mjs";

export { resolveBioSkillBase };

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

const ACTIVE_STORAGE_KEY = "wh-craft-active-id";
const QUALITY_SHORT = { poor: "Poor", common: "Comm.", good: "Good", best: "Best", artisan: "Artisan" };

function _readSavedActiveId() {
  try { return globalThis.sessionStorage?.getItem?.(ACTIVE_STORAGE_KEY) || ""; }
  catch { return ""; }
}

function _writeSavedActiveId(id) {
  try {
    if (id) globalThis.sessionStorage?.setItem?.(ACTIVE_STORAGE_KEY, String(id));
    else globalThis.sessionStorage?.removeItem?.(ACTIVE_STORAGE_KEY);
  } catch { /* ignore */ }
}

function _newProject(mode = "craft") {
  const base = createCraftProjectTemplate(mode, {
    crafterId: crafterChoices()[0]?.id || "",
    createdBy: globalThis.game?.user?.id || ""
  });
  base.categoryKey = CRAFT_CATEGORIES[3].key;
  return base;
}

export class CraftWorkshop extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-craft-workshop",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-craft", "wh-cwx"],
    position: { width: Math.min(1120, (globalThis.innerWidth || 1200) - 60), height: Math.min(760, (globalThis.innerHeight || 900) - 60) },
    window: { title: "Мастерская — Крафт и Исследования", resizable: true, icon: "fa-solid fa-hammer" }
  };
  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/craft-workshop.hbs", scrollable: [".cwx-rail-list", ".cwx-main"] }
  };

  constructor(options = {}) {
    const pos = {
      width: Math.min(1120, (globalThis.innerWidth || 1200) - 60),
      height: Math.min(760, (globalThis.innerHeight || 900) - 60)
    };
    super(foundry.utils.mergeObject({ position: pos }, options, { inplace: false }));
    this.projects = [];
    this.activeId = _readSavedActiveId();
    this.catGroup = {};
    this._rolling = false;
    this._onWorldSync = () => {
      this._loadFromWorld();
      if (this.rendered) this.render();
    };
    this._loadFromWorld();
    registerCraftRefresher(this._onWorldSync);
  }

  _loadFromWorld() {
    const world = loadCraftProjects();
    if (world.length) {
      this.projects = world;
    } else if (!(this.projects.length === 1 && this.projects[0]._draft)) {
      const draft = _newProject();
      draft._draft = true;
      this.projects = [draft];
    }
    if (!this.activeId || !this.projects.some(p => p.id === this.activeId)) {
      this.activeId = this.projects[0]?.id || "";
    }
  }

  _active() { return this._proj(this.activeId) || this.projects[0]; }

  async _persistPatch(proj, patch) {
    if (!proj) return false;
    let ok;
    if (proj._draft) {
      const clean = { ...proj };
      delete clean._draft;
      ok = await upsertCraftProject(clean);
      if (ok) delete proj._draft;
    } else {
      ok = await patchCraftProject(proj.id, patch);
    }
    if (!ok) {
      this._loadFromWorld();
      if (this.rendered) this.render();
    }
    return ok;
  }

  async close(options) {
    unregisterCraftRefresher(this._onWorldSync);
    return super.close(options);
  }

  async _prepareContext(options) {
    registerCraftRefresher(this._onWorldSync);
    if (!this.projects?.length) this._loadFromWorld();
    await Promise.all([ensureStyle("craft"), ensureTemplates(CRAFT_SUBTEMPLATES)]);
    return { ...(await super._prepareContext(options)), ...this.getData() };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    decorateCogFrame(this.element);
    const part = this.element.querySelector('[data-application-part="main"]') ?? this.element;
    this.activateListeners(part);
  }

  _proj(pid) { return this.projects.find(p => p.id === pid) || null; }

  /** Крафтер для отображения (видим партийных и наблюдаемых актёров). */
  _crafter(proj) {
    const a = game.actors?.get(proj?.crafterId) || null;
    if (!a) return null;
    return canViewCraftActor(a) ? a : null;
  }

  /** Крафтер для бросков и списания усталости (требует права OWNER или ГМ). */
  _controllableCrafter(proj) {
    const a = game.actors?.get(proj?.crafterId) || null;
    if (!a) return null;
    return canControlCraftActor(a) ? a : null;
  }

  _reqs(proj, category) {
    if (proj.mode === "research") return [{ group: "forbiddenLore" }];
    return category?.req || [];
  }

  _resolve(proj) { return resolveCraftProject(this, proj); }
  _bioCatalog() { return buildBioCatalog(); }
  _bioVM(proj) { return buildBioVM(proj, this._crafter(proj)); }
  _projectVM(proj) { return buildProjectVM(this, proj, QUALITY_SHORT); }

  getData() {
    const list = this.projects.map(p => this._projectVM(p));
    const fx = this._fx; this._fx = null;
    return {
      fx,
      isGM: game.user.isGM,
      projects: list,
      cur: list.find(p => p.active) || list[0],
      multiple: this.projects.length > 1,
      materials: CRAFT_MATERIALS,
      icoCraft: craftIcon("craft"), icoResearch: craftIcon("research"),
      icoCrafter: craftIcon("crafter"), icoTools: craftIcon("tools"),
      icoShift: craftIcon("shift"), icoQuality: craftIcon("quality"), icoMaterial: craftIcon("material"),
      icoBio: craftIcon("bio"), icoBiomass: craftIcon("biomass"),
      icoSolution: craftIcon("solution"), icoTemplate: craftIcon("template")
    };
  }

  activateListeners(el) {
    const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
    const pidOf = (t) => t.closest("[data-pid]")?.dataset.pid;
    const on = (sel, evt, fn) => el.querySelectorAll(sel).forEach(n => n.addEventListener(evt, fn));
    const upd = (t, patchFn) => {
      const p = this._proj(pidOf(t));
      if (!p) return;
      if (!canEditCraftProject(p)) {
        ui.notifications?.warn("Редактировать этот проект может владелец мастера или ГМ.");
        return;
      }
      const patch = patchFn(p);
      if (!patch || typeof patch !== "object") return;
      Object.assign(p, patch);
      this.render();
      this._persistPatch(p, patch).catch(err => console.warn("warhammer-dbc | craft patch:", err));
    };

    on("[data-act=select]", "click", e => {
      this.activeId = pidOf(e.currentTarget);
      _writeSavedActiveId(this.activeId);
      this.render();
    });
    on("[data-act=add-project]", "click", async e => {
      const p = _newProject(e.currentTarget.dataset.newMode || "craft");
      this.projects = this.projects.filter(x => !x._draft);
      this.projects.push(p);
      this.activeId = p.id;
      _writeSavedActiveId(p.id);
      this.render();
      const ok = await upsertCraftProject(p);
      if (!ok) {
        this._loadFromWorld();
        if (this.rendered) this.render();
      }
    });
    on("[data-act=remove]", "click", async e => {
      e.stopPropagation();
      try {
        const pid = pidOf(e.currentTarget);
        const p = this._proj(pid);
        if (!p) return;
        if (!canEditCraftProject(p)) {
          ui.notifications?.warn("Удалить этот проект может владелец мастера или ГМ.");
          return;
        }
        if (p.project.accumulated > 0 || p.bioCycle > 0) {
          const ok = await foundry.applications.api.DialogV2.confirm({ classes: ["warhammer-dbc"], window: { title: "Удалить проект?" }, content: "<p>Накопленный прогресс проекта будет потерян.</p>", rejectClose: false });
          if (!ok) return;
        }
        const wasDraft = Boolean(p._draft);
        this.projects = this.projects.filter(x => x.id !== pid);
        if (!this.projects.length) {
          const draft = _newProject();
          draft._draft = true;
          this.projects.push(draft);
        }
        if (!this._proj(this.activeId)) {
          this.activeId = this.projects[0].id;
          _writeSavedActiveId(this.activeId);
        }
        this.render();
        if (!wasDraft) {
          const ok = await deleteCraftProject(pid);
          if (!ok) {
            this._loadFromWorld();
            if (this.rendered) this.render();
          }
        }
      } catch (err) {
        console.error("warhammer-dbc | CraftWorkshop remove:", err);
        ui.notifications?.error(`Мастерская: ${err?.message || "не удалось удалить проект"}`);
      }
    });
    on("[data-cat-group]", "click", e => { this.catGroup[pidOf(e.currentTarget)] = e.currentTarget.dataset.catGroup; this.render(); });
    on("[data-rarity]", "click", e => upd(e.currentTarget, () => ({ rarity: num(e.currentTarget.dataset.rarity), baseBank: null })));
    on("[data-quality]", "click", e => upd(e.currentTarget, () => ({ quality: e.currentTarget.dataset.quality })));
    on("[data-research]", "click", e => upd(e.currentTarget, () => ({ researchKind: e.currentTarget.dataset.research })));
    on("[data-step]", "click", e => upd(e.currentTarget, p => {
      const f = e.currentTarget.dataset.field, d = num(e.currentTarget.dataset.step);
      const val = (f === "assistants" || f === "machineSize") ? Math.max(0, num(p[f]) + d) : num(p[f]) + d;
      return { [f]: val };
    }));
    on("[data-act=bank-auto]", "click", e => upd(e.currentTarget, () => ({ baseBank: null })));
    on("[name=ptitle]", "change", e => upd(e.currentTarget, () => ({ title: e.target.value })));

    on("[data-mode]", "click", e => upd(e.currentTarget, () => ({ mode: e.currentTarget.dataset.mode, skillChoices: {}, baseBank: null })));
    on("[name=crafter]", "change", e => upd(e.currentTarget, () => ({ crafterId: e.target.value, skillChoices: {} })));
    on("[data-cat]", "click", e => upd(e.currentTarget, () => ({ categoryKey: e.currentTarget.dataset.cat, skillChoices: {}, baseBank: null })));
    on("[data-slot]", "change", e => upd(e.currentTarget, p => ({
      skillChoices: { ...(p.skillChoices || {}), [Number(e.currentTarget.dataset.slot)]: e.target.value }
    })));

    on("[name=tool]", "change", e => upd(e.currentTarget, () => ({ toolKey: e.target.value })));
    on("[name=basebank]", "change", e => upd(e.currentTarget, () => ({ baseBank: Math.max(1, num(e.target.value, 1)) })));
    on("[name=machinesize]", "change", e => upd(e.currentTarget, () => ({ machineSize: Math.max(0, num(e.target.value, 0)) })));
    on("[name=gmmod]", "change", e => upd(e.currentTarget, () => ({ gmMod: num(e.target.value) })));
    on("[name=assistants]", "change", e => upd(e.currentTarget, () => ({ assistants: Math.max(0, num(e.target.value)) })));
    on("[name=improve]", "change", e => upd(e.currentTarget, () => ({ improve: e.target.checked })));
    on("[name=monotony]", "change", e => upd(e.currentTarget, () => ({ monotony: e.target.checked })));
    on("[name=slowshift]", "change", e => upd(e.currentTarget, () => ({ slowShift: e.target.checked })));

    // Биолаборатория
    on("[name=vat]", "change", e => upd(e.currentTarget, () => ({ vatKey: e.target.value })));
    on("[name=bio-target]", "change", e => upd(e.currentTarget, () => ({ bioTarget: e.target.value })));
    on("[name=bio-skill]", "change", e => upd(e.currentTarget, () => ({ bioSkill: e.target.value })));
    on("[name=bio-implant]", "change", e => upd(e.currentTarget, () => ({ bioImplant: e.target.value, bioCycle: 0, bioLog: [] })));
    on("[data-act=bio-cycle]", "click", e => {
      this._rollCycle(pidOf(e.currentTarget)).catch(err => {
        console.error("warhammer-dbc | CraftWorkshop bio-cycle:", err);
        ui.notifications?.error(`Мастерская: ${err?.message || "ошибка цикла биолаборатории"}`);
      });
    });
    on("[data-act=bio-reset]", "click", e => upd(e.currentTarget, () => ({ bioCycle: 0, bioLog: [] })));

    on("[data-act=shift]", "click", e => {
      this._rollShift(pidOf(e.currentTarget)).catch(err => {
        console.error("warhammer-dbc | CraftWorkshop shift:", err);
        ui.notifications?.error(`Мастерская: ${err?.message || "ошибка смены крафта"}`);
      });
    });
    on("[data-act=reset]", "click", e => upd(e.currentTarget, () => ({ project: { accumulated: 0, shifts: 0, fatigue: 0, log: [] } })));
  }

  async _rollCycle(pid) {
    if (this._rolling) return;
    const proj = this._proj(pid);
    if (!proj) return;
    const crafter = this._controllableCrafter(proj);
    if (!crafter) { ui.notifications?.warn("Бросать цикл может владелец выбранного мастера или ГМ."); return; }

    const vm = this._bioVM(proj);
    if (vm.blocked) { ui.notifications?.warn(vm.blocks[0]); return; }
    if (!proj.bioImplant) { ui.notifications?.warn("Выберите, что выращиваем."); return; }

    this._rolling = true;
    try {
      const normSkillKey = (proj.bioSkill === "chymistry" || proj.bioSkill === "chymist") ? "chymistryAndChymist" : proj.bioSkill;
      const skillDef = BIO_TEST_SKILLS.find(k => k.key === normSkillKey) || BIO_TEST_SKILLS[0];
      const base = resolveBioSkillBase(crafter, skillDef.key);
      const fatigueInfo = evaluateFatiguePenalty(crafter, "int");
      const fatigueMod = fatigueInfo.penalty || 0;
      // Корбук стр. 26: Предел ≤ 0 — автоматический провал (не зажимаем в 1!).
      const limit = base + vm.mod + fatigueMod;
      const entryCheck = checkBioEntryReqs(crafter);
      const mode = entryCheck.ok ? "normal" : "dis";

      const tRes = await rollTest(limit, { ...testOpts(crafter, "int"), mode });
      const rv = tRes.roll.total;
      const dos = tRes.success ? tRes.deg : -tRes.deg;

      let outcome, resultQuality = proj.bioTarget, advance = 0;
      if (tRes.autoFail || tRes.critFail || dos <= -5) {
        outcome = BIO_OUTCOMES[3]; advance = 0; resultQuality = "—";
      } else if (tRes.critSuccess || dos >= 5) {
        outcome = BIO_OUTCOMES[0]; advance = 1; if (proj.bioTarget === "poor") resultQuality = "common";
      } else if (tRes.success) {
        outcome = BIO_OUTCOMES[1]; advance = 1;
      } else {
        outcome = BIO_OUTCOMES[2]; advance = 1; resultQuality = failQuality(proj.bioTarget, { haemonculi: vm.haemonculi });
      }

      const qLbl = BIO_QLBL[resultQuality] || resultQuality;
      proj.bioCycle = outcome.key === "critFail" ? 0 : (proj.bioCycle || 0) + advance;
      proj.bioLog = (proj.bioLog || []).concat([{
        cycle: proj.bioCycle, roll: rv, limit, dos, outcome: outcome.label, quality: qLbl
      }]).slice(-50);

      const targetLbl = vm.targets.find(t => t.selected)?.label || "";
      this._fx = { pid, bio: true, dos, rv, limit, ok: tRes.success, crit: outcome.key === "critFail", label: outcome.label };
      const cls = outcome.key === "critSuccess" || outcome.key === "success" ? "good" : (outcome.key === "fail" ? "mid" : "bad");
      const disNote = mode === "dis"
        ? `<div class="wh-craft-roll-line fail">Помеха (нет допуска: ${esc(entryCheck.missing.join(", "))} · второй бросок: ${tRes.other})</div>`
        : "";
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: crafter }),
        rolls: tRes.rolls,
        sound: CONFIG.sounds?.dice,
        content: `<div class="wh-craft-msg wh-bio-msg">
          <div class="wh-craft-msg-head">${craftIcon("bio")}Цикл роста — ${esc(crafter.name)}</div>
          <div class="wh-bio-msg-what">${esc(proj.bioImplant)} · цель ${esc(targetLbl)}</div>
          <div class="wh-craft-msg-roll">1d100 = <b>${rv}</b> против <b>${limit}</b>
            (${esc(skillDef.label)} ${vm.modSign}${vm.mod}${fatigueMod ? ` · ${esc(fatigueInfo.reason || `усталость ${fatigueMod}`)}` : ""})</div>
          ${disNote}
          <div class="wh-bio-msg-out ${cls}"><b>${esc(outcome.label)}</b> · ${Math.abs(dos)} ст. — итог: <b>${esc(qLbl)}</b></div>
          <div class="wh-bio-msg-text">${esc(outcome.text)}</div>
          <div class="wh-bio-msg-cycle">Цикл ${proj.bioCycle} из ${vm.cycles}${proj.bioCycle >= vm.cycles ? " — СБОР УРОЖАЯ" : ""}</div>
        </div>`
      }, chatMode()));
      await this._persistPatch(proj, { bioCycle: proj.bioCycle, bioLog: proj.bioLog });
      if (this.rendered) this.render();
    } catch (err) {
      console.error("warhammer-dbc | CraftWorkshop _rollCycle:", err);
      ui.notifications?.error(`Мастерская: ${err?.message || "ошибка цикла биолаборатории"}`);
    } finally {
      this._rolling = false;
    }
  }

  async _rollShift(pid) {
    if (this._rolling) return;
    const proj = this._proj(pid);
    if (!proj) return;
    const crafter = this._controllableCrafter(proj);
    if (!crafter) { ui.notifications?.warn("Отрабатывать смену может владелец выбранного мастера или ГМ."); return; }
    const R = this._resolve(proj);
    if (R.combined.limit == null) { ui.notifications?.warn("Выберите навык(и) для теста."); return; }

    this._rolling = true;
    try {
      const mono = R.monotonyEffective ? -30 : 0;
      const assist = R.assistEffective;
      const assistBonus = assist * 10;
      const limit = R.combined.limit + mono + assistBonus;
      const rollModeAdv = R.slowShiftActive ? "adv" : "normal";

      const tRes = await rollTest(limit, { ...testOpts(crafter, R.limitingChar), mode: rollModeAdv });
      const rv = tRes.roll.total;
      const dos = tRes.success ? tRes.deg : -tRes.deg;

      const gain = tRes.success ? (tRes.deg + assist) : 0;
      proj.project = {
        accumulated: (proj.project?.accumulated || 0) + gain,
        shifts: (proj.project?.shifts || 0) + 1,
        fatigue: (proj.project?.fatigue || 0) + 1,
        log: (proj.project?.log || []).concat([{ n: (proj.project?.shifts || 0) + 1, rv, limit, dos, gain }]).slice(-30)
      };
      const done = proj.project.accumulated >= R.bank;
      this._fx = { pid, gain, dos, rv, limit, done, ok: tRes.success };

      try {
        const fat = crafter.system.fatigue?.value || 0;
        await crafter.update({ "system.fatigue.value": fat + 1 });
      } catch (e) { console.warn("warhammer-dbc | craft fatigue", e); }

      const skillList = R.combined.rows.map(r => `${esc(r.label)}: ${r.isPrimary ? `<b>${r.total}</b> (лимит)` : `${r.total}`}${r.synergy ? ` +${r.synergy} син.` : ""}`).join("; ");
      const critFailWarn = tRes.critFail
        ? (R.talents.safetyPrecautions
          ? `<div class="wh-craft-roll-line ok"><b>Техника Безопасности:</b> Критический провал не уничтожает накопленные Успехи в банке (корбук стр. 101).</div>`
          : `<div class="wh-craft-roll-line fail"><b>Критический провал!</b> По правилам крафта (стр. 467) теряется 5–15 накопленных Успехов (или портится деталь — по решению ГМа).</div>`)
        : "";
      const slowNote = R.slowShiftActive
        ? `<div class="wh-craft-roll-line ok">Медленная смена (+4 ч): +30 и Преимущество (второй бросок: ${tRes.other})</div>`
        : "";
      const rollMode = chatMode();
      const msg = applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: crafter }),
        rolls: tRes.rolls,
        sound: CONFIG.sounds?.dice,
        content: `
          <div class="wh-craft-msg">
            <div class="wh-craft-msg-head">${rollIcon("wrench","#6fe6ff")}${proj.mode === "research" ? "Смена исследования" : "Смена крафта"} — ${esc(crafter.name)}</div>
            <div class="wh-craft-roll-line">${skillList}</div>
            <div class="wh-craft-roll-line ${tRes.success ? "ok" : "fail"}">Комбинированный тест: <b>${rv}</b> vs Предел ${limit} → ${tRes.success ? `+${tRes.deg} успеха` : `${dos} (провал)`}</div>
            ${slowNote}
            ${critFailWarn}
            ${assist ? `<div class="wh-craft-roll-line ${tRes.success ? "ok" : ""}">Ассистенты (${assist}): +${assistBonus} к тесту${tRes.success ? `, +${assist} успеха` : " (при провале Успехи не добавляются)"}</div>` : ""}
            <div class="wh-craft-msg-sum ${gain > 0 ? "ok" : "fail"}">Итог смены: <b>+${gain}</b> · Прогресс: <b>${proj.project.accumulated}</b>/${R.bank}${done ? " · <b style='color:var(--wh-ok, #5ee39a)'>ГОТОВО!</b>" : ""}</div>
            <div class="wh-craft-msg-foot">Смена №${proj.project.shifts} · Усталость +1 (крафтеру)${mono ? " · монотонность −30" : ""}${R.mods.fatigueMod ? ` · ${esc(R.fatigueInfo?.reason || `усталость ${R.mods.fatigueMod}`)}` : ""}</div>
          </div>`
      }, rollMode);
      await ChatMessage.create(msg);
      await this._persistPatch(proj, { project: proj.project });
      if (this.rendered) this.render();
    } catch (err) {
      console.error("warhammer-dbc | CraftWorkshop _rollShift:", err);
      ui.notifications?.error(`Мастерская: ${err?.message || "ошибка смены крафта"}`);
    } finally {
      this._rolling = false;
    }
  }
}

let _instance = null;
export function openCraftWorkshop(actor = null) {
  if (!_instance) _instance = new CraftWorkshop();
  if (actor?.id) {
    _instance._loadFromWorld();
    const ownProj = _instance.projects.find(p => p?.crafterId === actor.id);
    if (ownProj) {
      _instance.activeId = ownProj.id;
      _writeSavedActiveId(ownProj.id);
    } else if (_instance.projects.length === 1 && _instance.projects[0]?._draft) {
      _instance.projects[0].crafterId = actor.id;
    }
  }
  _instance.render({ force: true });
  return _instance;
}
export function refreshCraftWorkshop() { if (_instance?.rendered) _instance.render(); }
