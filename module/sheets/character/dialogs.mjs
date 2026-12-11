// module/sheets/character/dialogs.mjs — диалоги листа персонажа (предметы, переименование, групповые навыки)
import { CHARACTERISTICS, SKILL_RANKS } from "../../constants/characteristics.mjs";
import { GEAR_ITEM_TYPES, ITEM_TYPES } from "../../constants/items.mjs";
import {
  GROUP_SKILLS_DEF,
  buildGroupSkillSelectModel,
  getGroupSkillSpecMeta,
  specialtyMatches
} from "../../constants/skills.mjs";
import { esc } from "../../helpers/html.mjs";
import { skillCumCostFor } from "./listeners/advance-skills.mjs";

const { DialogV2 } = foundry.applications.api;

const RANK_KEYS = ["untrained", "knows", "trained", "veteran", "expert"];

export class DialogMixin {
  async _showAddItemDialog() {
    // Только снаряжение — без талантов/черт/психосил/расстройств и пр.
    const options = GEAR_ITEM_TYPES
      .map(type => `<option value="${esc(type)}">${esc(ITEM_TYPES[type])}</option>`).join("");
    const type = await DialogV2.prompt({
      window: { title: "Добавить предмет" },
      classes: ["dialog", "wh-add-item-dialog", "warhammer-dbc", "wh-holo"],
      position: { width: 360 },
      content: `<div class="wh-skill-add-dlg">
        <label class="wh-ae-field">
          <span class="wh-ae-lbl">Тип предмета</span>
          <select id="new-item-type" name="type" class="wh-add-item-select">${options}</select>
        </label>
      </div>`,
      ok: {
        icon: "fa-solid fa-plus",
        label: "Создать",
        callback: (_ev, btn) => btn.form?.querySelector("#new-item-type")?.value || null
      },
      rejectClose: false
    });
    if (!type) return;
    const label = ITEM_TYPES[type] || "Новый предмет";
    await Item.create({ name: `New ${label}`, type }, { parent: this.actor });
  }

  // ── Переименование специализации ──────────────────────────────────────────

  async _showRenameDialog(currentName, { title = "Переименовать специализацию", okLabel = "Сохранить" } = {}) {
    const safeVal = esc(currentName ?? "");
    const res = await DialogV2.prompt({
      window: { title },
      classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-rename-dialog"],
      position: { width: 400 },
      content: `<div class="wh-skill-add-dlg">
        <label class="wh-ae-field">
          <span class="wh-ae-lbl">Название специализации</span>
          <input type="text" id="rename-input" name="name" value="${safeVal}" autofocus
            placeholder="Введите название…" autocomplete="off"/>
        </label>
      </div>`,
      ok: {
        icon: "fa-solid fa-check",
        label: okLabel,
        callback: (_ev, btn) => (btn.form?.querySelector("#rename-input")?.value || "").trim() || null
      },
      render: (_ev, app) => {
        const inp = app?.element?.querySelector("#rename-input");
        if (inp) setTimeout(() => { inp.focus(); inp.select(); }, 30);
      },
      rejectClose: false
    });
    return res || null;
  }

  // ── Добавление специализации группового навыка из каталога книг (кнопка +) ──

  async _addGroupSkill(groupKey) {
    const def = GROUP_SKILLS_DEF[groupKey];
    if (!def) return;

    const existing = this.actor.system.groupSkills?.[groupKey] ?? [];
    const model = buildGroupSkillSelectModel(groupKey, existing);
    const defaultSel = model.firstAvailable || "__custom__";

    const buildSelectHtml = (filterRaw = "", keepVal = defaultSel) => {
      const q = String(filterRaw || "").trim().toLowerCase().replace(/ё/g, "е");
      let matched = 0;
      let firstVisible = "";
      let selectedStillValid = false;
      const groupsHtml = [];

      for (const sec of model.sections) {
        const opts = [];
        for (const it of sec.items) {
          if (q) {
            const hay = `${it.name} ${it.en || ""} ${it.hint || ""} ${sec.section}`.toLowerCase().replace(/ё/g, "е");
            if (!hay.includes(q)) continue;
          }
          matched++;
          if (!firstVisible && !it.owned) firstVisible = it.name;
          if (!firstVisible) firstVisible = it.name;
          const isSel = keepVal === it.name;
          if (isSel) selectedStillValid = true;
          const enSuffix = it.en && it.en.toLowerCase() !== it.name.toLowerCase() ? ` (${it.en})` : "";
          const ownTag = it.owned ? " ✓ уже есть" : "";
          opts.push(
            `<option value="${esc(it.name)}" ${it.owned ? "disabled" : ""} ${isSel && !it.owned ? "selected" : ""}>${esc(it.name)}${esc(enSuffix)}${ownTag}</option>`
          );
        }
        if (opts.length) {
          groupsHtml.push(`<optgroup label="${esc(sec.section)}">${opts.join("")}</optgroup>`);
        }
      }

      const customSelected = keepVal === "__custom__" || (!selectedStillValid && !firstVisible);
      groupsHtml.push(
        `<optgroup label="Произвольный ввод"><option value="__custom__" ${customSelected ? "selected" : ""}>✎ Своя специализация…</option></optgroup>`
      );

      return { html: groupsHtml.join(""), matched, firstVisible, customSelected, selectedStillValid };
    };

    const initialSelect = buildSelectHtml("", defaultSel);
    const content = `
      <div class="wh-skill-add-dlg">
        <label class="wh-ae-field">
          <span class="wh-ae-lbl">Поиск по книгам DoomBC</span>
          <input type="search" id="wh-spec-filter" placeholder="Начните вводить название (рус. или англ.)…" autocomplete="off"/>
        </label>

        <label class="wh-ae-field">
          <span class="wh-ae-lbl">Специализация — ${esc(def.label)}</span>
          <select id="wh-spec-select" name="specialty">${initialSelect.html}</select>
        </label>

        <div class="wh-spec-meta" id="wh-spec-meta"></div>

        <label class="wh-ae-field wh-spec-custom-wrap" id="wh-spec-custom-wrap" style="display:none;">
          <span class="wh-ae-lbl">Своё название специализации</span>
          <input type="text" id="wh-spec-custom" placeholder="Например: Сектор Каликсида, Дом Навигаторов…" autocomplete="off"/>
        </label>

        <div class="wh-spec-bottom">
          <label class="wh-ae-field wh-spec-rank-field">
            <span class="wh-ae-lbl">Начальный уровень</span>
            <select id="wh-spec-rank" name="rank"></select>
          </label>
          <label class="wh-spec-grant-chk" data-tooltip="Если навык выдан архетипом, родным миром или расой — опыт не списывается (0 XP)">
            <input type="checkbox" id="wh-spec-granted"/>
            <span>★ Выдан бесплатно (0 XP)</span>
          </label>
        </div>
      </div>`;

    const readForm = (root) => {
      const selVal = String(root?.querySelector("#wh-spec-select")?.value || "");
      const customVal = String(root?.querySelector("#wh-spec-custom")?.value || "").trim();
      const filterVal = String(root?.querySelector("#wh-spec-filter")?.value || "").trim();
      const specialty = selVal === "__custom__" ? (customVal || filterVal) : selVal.trim();
      const rank = String(root?.querySelector("#wh-spec-rank")?.value || "untrained");
      const granted = Boolean(root?.querySelector("#wh-spec-granted")?.checked);
      return { specialty, rank, granted, isCustom: selVal === "__custom__" };
    };

    const picked = await DialogV2.wait({
      window: { title: `Добавить навык: ${def.label}`, icon: "fa-solid fa-book-open" },
      classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-skill-add-dialog"],
      position: { width: 490 },
      content,
      buttons: [
        {
          action: "add",
          label: "Добавить",
          icon: "fa-solid fa-plus",
          default: true,
          callback: (_ev, _btn, dialog) => readForm(dialog.element)
        },
        {
          action: "cancel",
          label: "Отмена",
          icon: "fa-solid fa-xmark",
          type: "button",
          callback: () => null
        }
      ],
      render: (_ev, dialog) => {
        const root = dialog?.element;
        if (!root) return;
        const filterEl = root.querySelector("#wh-spec-filter");
        const selEl = root.querySelector("#wh-spec-select");
        const metaEl = root.querySelector("#wh-spec-meta");
        const customWrap = root.querySelector("#wh-spec-custom-wrap");
        const customInp = root.querySelector("#wh-spec-custom");
        const rankEl = root.querySelector("#wh-spec-rank");
        const grantEl = root.querySelector("#wh-spec-granted");

        let customEdited = false;

        const refreshRankOptions = (specName, entryChar) => {
          const prevRank = rankEl.value || "untrained";
          const isGranted = Boolean(grantEl.checked);
          const pid = { group: groupKey, specialty: specName, spec: specName };
          rankEl.innerHTML = RANK_KEYS.map(rk => {
            const rInfo = SKILL_RANKS[rk];
            const cost = isGranted ? 0 : skillCumCostFor(this.actor, def, rk, entryChar, "untrained", pid);
            const xpStr = rk === "untrained" ? "0 XP" : `${cost} XP`;
            return `<option value="${rk}" ${rk === prevRank ? "selected" : ""}>${esc(rInfo?.label || rk)} · ${xpStr}</option>`;
          }).join("");
        };

        const syncDetails = () => {
          const val = String(selEl.value || "");
          const isCustom = val === "__custom__";
          customWrap.style.display = isCustom ? "" : "none";
          if (isCustom) {
            if (!customEdited) customInp.value = filterEl.value.trim();
            const baseAbbr = CHARACTERISTICS[def.char]?.abbr || def.char.toUpperCase();
            metaEl.innerHTML = `<div class="wh-spec-meta-top"><b>Своя специализация</b><span>Х-ка: ${esc(baseAbbr)}</span></div>
              <div class="wh-spec-meta-hint">Можно указать любой регион, организацию, язык или ремесло из кампании.</div>`;
            refreshRankOptions(customInp.value.trim(), def.char);
          } else {
            const meta = getGroupSkillSpecMeta(groupKey, val);
            const effChar = meta?.char || def.char;
            const charAbbr = CHARACTERISTICS[effChar]?.abbr || effChar.toUpperCase();
            const srcBadge = meta?.section ? `<em>${esc(meta.section)}</em>` : "";
            const hintText = meta?.hint || `Специализация группы «${def.label}».`;
            metaEl.innerHTML = `<div class="wh-spec-meta-top">${srcBadge}<span>Х-ка: ${esc(charAbbr)}</span></div>
              <div class="wh-spec-meta-hint">${esc(hintText)}</div>`;
            refreshRankOptions(val, effChar);
          }
        };

        filterEl?.addEventListener("input", () => {
          const q = filterEl.value;
          const built = buildSelectHtml(q, selEl.value);
          selEl.innerHTML = built.html;
          if (!built.selectedStillValid && built.firstVisible) {
            selEl.value = built.firstVisible;
          } else if (built.customSelected) {
            selEl.value = "__custom__";
          }
          syncDetails();
        });

        selEl?.addEventListener("change", () => {
          syncDetails();
          if (selEl.value === "__custom__") customInp?.focus();
        });
        grantEl?.addEventListener("change", () => {
          if (grantEl.checked && rankEl.value === "untrained") rankEl.value = "knows";
          syncDetails();
        });
        customInp?.addEventListener("input", () => {
          customEdited = true;
          if (selEl.value === "__custom__") refreshRankOptions(customInp.value.trim(), def.char);
        });

        syncDetails();
        setTimeout(() => selEl?.focus(), 30);
      },
      rejectClose: false
    });

    if (!picked || typeof picked !== "object") return;
    const specialty = String(picked.specialty || "").trim();
    if (!specialty) return;

    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[groupKey] ?? []);
    if (entries.some(e => specialtyMatches(e?.specialty, specialty))) {
      ui.notifications?.warn?.(`Навык «${def.label}: ${specialty}» уже есть на листе персонажа.`);
      return;
    }

    const meta = getGroupSkillSpecMeta(groupKey, specialty);
    const entryChar = meta?.char || def.char;
    const rank = RANK_KEYS.includes(picked.rank) ? picked.rank : "untrained";
    const grantedRank = picked.granted && rank !== "untrained" ? rank : "untrained";
    const pid = { group: groupKey, specialty, spec: specialty };
    const cost = skillCumCostFor(this.actor, def, rank, entryChar, grantedRank, pid);
    const charTotal = this.actor.system.characteristics?.[entryChar]?.total ?? 0;
    const rankBonus = SKILL_RANKS[rank]?.bonus ?? -20;

    const newEntry = {
      specialty,
      rank,
      grantedRank,
      cost,
      total: charTotal + rankBonus
    };
    if (entryChar !== def.char || groupKey === "trade") {
      newEntry.char = entryChar;
    }

    entries.push(newEntry);
    await this.actor.update({ [`system.groupSkills.${groupKey}`]: entries });
  }
}
