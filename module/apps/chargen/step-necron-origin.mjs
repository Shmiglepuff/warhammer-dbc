// module/apps/chargen/step-necron-origin.mjs
// ════════════════════════════════════════════════════════════════════════
//  Этап II-альт Мастера создания для Некронов — строго по «Liber Aeternum» (Гл. I–II):
//   • 15 Династий и Путей (6 Великих + 5 Особых + 4 Вне Династий);
//   • 3 Опциональные Субрасы-Аномалии (0 / 500 / 800 / 1000 XP, Майнарх −250 XP) + шасси Уничтожителя;
//   • 20 Отголосков Времени Плоти (1d20);
//   • 5 Принципов Триархии + 20 Доброкачественных Причуд;
//   • Встроенный выбор 7 Дисциплин Криптекологии на этапе Архетипа.
// ════════════════════════════════════════════════════════════════════════
import { CHARACTERISTICS, APTITUDES, aptitudeKey } from "../../constants/characteristics.mjs";
import { NECRON_DYNASTIES } from "../../constants/necrons/core.mjs";
import {
  NECRON_SUBRACES, NECRON_ECHOES_OF_FLESH, NECRON_TRIARCH_PRINCIPLES,
  NECRON_CRYPTEK_DISCIPLINES, NECRON_BENIGN_QUIRKS
} from "../../constants/necrons/chargen.mjs";
import { ruTalentString, ruTraitEntry } from "../../sheets/character/shared.mjs";
import { esc } from "../../helpers/html.mjs";
import { fmtSigned, shortSnippet } from "./step-origin.mjs";

const GROUP_LABEL = {
  great: "Великая Династия",
  special: "Особая Династия",
  nondynastic: "Вне Династий",
  outsider: "Вне Династий"
};

function ruAptLabel(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^any$/i.test(s)) return "Любая";
  const k = aptitudeKey(s);
  return k && APTITUDES[k] ? APTITUDES[k] : s;
}

const DYNASTY_CREST_IDS = new Set([
  "sautekh", "szarekhan", "mephrit", "nihilakh", "nephrekh", "novokh",
  "maynarkh", "ogdobekh", "oruscar", "ithakas", "thokt"
]);

function dynastyCrestUrl(dynastyId) {
  const key = DYNASTY_CREST_IDS.has(dynastyId) ? dynastyId : "outsider";
  const rel = `systems/warhammer-dbc/assets/necrons/dynasties/${key}.webp`;
  return globalThis.foundry?.utils?.getRoute ? globalThis.foundry.utils.getRoute(rel) : rel;
}

export class CharGenNecronOriginMixin {
  _necronOriginStep() {
    const S = this.S;
    const nb = this._necronBundle();
    const activeTab = ["dynasty", "subrace", "echo", "principle"].includes(S.necronOriginTab) ? S.necronOriginTab : "dynasty";

    const tabs = [
      { key: "dynasty",   label: "Династия",          count: NECRON_DYNASTIES.length,      has: Boolean(nb.dynasty) },
      { key: "subrace",   label: "Оболочка",          count: NECRON_SUBRACES.length,       has: Boolean(nb.subrace) },
      { key: "echo",      label: "Отголосок плоти",   count: NECRON_ECHOES_OF_FLESH.length, has: Boolean(nb.echo) },
      { key: "principle", label: "Принцип и причуда", count: NECRON_TRIARCH_PRINCIPLES.length, has: Boolean(nb.principle) }
    ];
    const tabChips = tabs.map(t => `<a class="cg-chip ${t.key === activeTab ? "on" : ""}" data-nec-tab="${esc(t.key)}">
      ${esc(t.label)}<em>${esc(String(t.count))}</em>${t.has ? `<i class="fa-solid fa-check cg-ael-tab-ok"></i>` : ""}
    </a>`).join("");

    const banner = `<div class="cg-gear-intro cg-nec-banner">
      <span class="cg-nec-banner-ico"><img src="${esc(dynastyCrestUrl(nb.dynasty?.id))}" alt="" decoding="async"/></span>
      <div class="cg-nec-banner-tx">
        <b>Бесконечная Империя · Liber Aeternum</b>
        <p>4 слоя сборки: <b>Отголосок Плоти</b> (1d20) → <b>Аномалия Оболочки</b> (субраса) → <b>9 Архетипов</b> → <b>15 Династий/Путей</b>. Вместо Очков Судьбы действуют <b>Очки Вечности</b> (запас = Inf.b, не сжигаются).</p>
      </div>
    </div>`;

    let tabBody;
    if (activeTab === "dynasty") {
      const q = String(S.aelOriginQuery || "").trim().toLocaleLowerCase("ru");
      let visible = 0;
      const cardsHtml = NECRON_DYNASTIES.map(d => {
        const searchStr = `${d.name} ${d.en} ${d.capital || ""} ${d.phaeron || ""} ${d.codeName || ""} ${d.code || ""}`.toLocaleLowerCase("ru");
        const hidden = Boolean(q && !searchStr.includes(q));
        if (!hidden) visible++;
        const on = d.id === nb.dynasty.id;
        const statTxt = Object.entries(d.stats || {}).map(([k, v]) => `${CHARACTERISTICS[k]?.abbr || k} ${fmtSigned(v)}`).join(", ");
        const crest = dynastyCrestUrl(d.id);
        return `<a class="cg-ael-card cg-nec-card ${on ? "on" : ""}" style="--dc:${esc(d.accent || "#2ce67a")}" data-nec-dynasty="${esc(d.id)}" data-search="${esc(searchStr)}"${hidden ? " hidden" : ""} data-tooltip="${esc(d.code || "")}">
          <span class="cg-nec-crest"><img src="${esc(crest)}" alt="${esc(d.name)}" loading="lazy" decoding="async"/></span>
          <span class="cg-nec-card-body">
            <span class="cg-ael-card-head">
              <b>${esc(d.name)}</b>
              <span class="cg-tag">${esc(GROUP_LABEL[d.group] || d.group)}</span>
            </span>
            <span class="cg-ael-chars">${esc([statTxt, (d.aptitudes || []).map(ruAptLabel).join(" + ")].filter(Boolean).join(" · "))}</span>
            <small>${esc(shortSnippet(`${d.codeName}: ${d.code}`, 115))}</small>
          </span>
        </a>`;
      }).join("");

      const maynarkhExtra = nb.dynasty.id === "maynarkh"
        ? `<section class="cg-sec">
            <h4><i class="fa-solid fa-skull"></i>Проклятие Майнарха <small>скидка −250 XP на проклятые субрасы и +10 на старте</small></h4>
            <div class="cg-pills">
              <a class="cg-pill ${S.necronMaynarkhCurse === "flayer" ? "on" : ""}" data-nec-maynarkh="flayer">+10 Вирус Свежевателя</a>
              <a class="cg-pill ${S.necronMaynarkhCurse !== "flayer" ? "on" : ""}" data-nec-maynarkh="destroyer">+10 Помрачение Уничтожителя</a>
            </div>
          </section>` : "";

      tabBody = `<div class="cg-ael-bar">
          <label class="cg-gear-search cg-ael-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-ael-search value="${esc(S.aelOriginQuery || "")}" placeholder="Поиск среди 15 Династий и Путей…" autocomplete="off"/></label>
          <button type="button" class="cg-raw cg-tool" data-act="nec-roll-dynasty"><i class="fa-solid fa-dice"></i><span>Случайная</span></button>
        </div>
        <div class="cg-ael-grid-meta"><span>Показано: <b data-ael-shown>${visible}</b> из ${NECRON_DYNASTIES.length}</span></div>
        <div class="cg-ael-grid">${cardsHtml}</div>
        ${maynarkhExtra}`;
    } else if (activeTab === "subrace") {
      const subCards = NECRON_SUBRACES.map(sr => {
        const on = sr.id === nb.subrace.id;
        const effXp = Math.max(0, (sr.xpCost || 0) - (sr.cursed && nb.dynasty.subraceDiscountXp ? nb.dynasty.subraceDiscountXp : 0));
        return `<a class="cg-sub ${on ? "on" : ""}" data-nec-subrace="${esc(sr.id)}">
          <span class="cg-subhead"><b>${esc(sr.name)}</b><em>${effXp ? `${effXp} XP` : "0 XP (база)"}</em></span>
          <small>${esc(sr.summary || "")}</small>
        </a>`;
      }).join("");

      let chassisHtml = "";
      if (nb.subrace.id === "destroyer_cultist" && Array.isArray(nb.subrace.chassisChoices)) {
        const curCh = nb.subraceChassis?.id || nb.subrace.chassisChoices[0]?.id;
        chassisHtml = `<section class="cg-sec">
          <h4><i class="fa-solid fa-gears"></i>Шасси Культиста-Уничтожителя <small>выберите боевой корпус</small></h4>
          <div class="cg-subs">${nb.subrace.chassisChoices.map(c => `<a class="cg-sub ${c.id === curCh ? "on" : ""}" data-nec-chassis="${esc(c.id)}">
            <span class="cg-subhead"><b>${esc(c.name)}</b>${c.id === curCh ? "<em>Выбрано</em>" : ""}</span>
            <small>${esc(Object.entries(c.stats || {}).map(([k, v]) => `${CHARACTERISTICS[k]?.abbr || k} ${fmtSigned(v)}`).join(", "))} · ${esc((c.traits || []).map(ruTraitEntry).join(", "))}</small>
          </a>`).join("")}</div>
        </section>`;
      }
      tabBody = `<section class="cg-sec">
          <h4><i class="fa-solid fa-dna"></i>Аномалии Оболочки (Субрасы Liber Aeternum) <small>совместимы с любым из 9 архетипов</small></h4>
          <div class="cg-subs">${subCards}</div>
        </section>${chassisHtml}`;
    } else if (activeTab === "echo") {
      const cardsHtml = NECRON_ECHOES_OF_FLESH.map(e => {
        const on = e.id === nb.echo.id;
        const mods = Object.entries(e.stats || {}).map(([k, v]) => `${CHARACTERISTICS[k]?.abbr || k} ${fmtSigned(v)}`).join(", ");
        const note = e.note || e.desc || "";
        const label = e.roll && !String(e.name || "").startsWith(`${e.roll}.`) ? `${e.roll}. ${e.name}` : e.name;
        return `<a class="cg-ael-card ${on ? "on" : ""}" data-nec-echo="${esc(e.id)}" data-tooltip="${esc(note)}">
          <span class="cg-ael-card-head">
            <b>${esc(label)}</b>
            ${e.degradation ? `<span class="cg-tag warn">+${e.degradation} Дегр.</span>` : ""}
          </span>
          <span class="cg-ael-chars">${esc([mods, ...(e.skills || []).map(sk => this.sheet._ruSkills(sk))].filter(Boolean).join(" · ") || "Без изменений")}</span>
          <small>${esc(note)}</small>
        </a>`;
      }).join("");
      tabBody = `<div class="cg-ael-bar">
          <span class="cg-hint" style="margin:0;">Кем ты был во Время Плоти до Биопереноса? Выберите или бросьте 1d20 (Liber Aeternum, стр. 16).</span>
          <button type="button" class="cg-raw cg-tool" data-act="nec-roll-echo"><i class="fa-solid fa-dice-d20"></i><span>Бросить 1d20</span></button>
        </div>
        <div class="cg-ael-grid">${cardsHtml}</div>`;
    } else {
      const prinCards = NECRON_TRIARCH_PRINCIPLES.map(pr => `<a class="cg-sub ${nb.principle.id === pr.id ? "on" : ""}" data-nec-principle="${esc(pr.id)}">
        <span class="cg-subhead"><b>${esc(pr.name)}</b><em>${esc((pr.stats || []).join(", "))}</em></span>
        <small>${esc(pr.dynasties)} · враждебный: ${esc(pr.hostile)}</small>
      </a>`).join("");
      const quirkCards = NECRON_BENIGN_QUIRKS.map(q => `<a class="cg-sub ${S.necronQuirk === q.id ? "on" : ""}" data-nec-quirk="${esc(q.id)}">
        <span class="cg-subhead"><b>${q.roll ? `${q.roll}. ` : ""}${esc(q.name)}</b>${S.necronQuirk === q.id ? "<em>Выбрано</em>" : ""}</span>
        <small>${esc(q.desc || "")}</small>
      </a>`).join("");
      tabBody = `<section class="cg-sec">
          <h4><span><i class="fa-solid fa-scale-balanced"></i> Принцип Триархии</span> <small>основная философия Бессмертного</small></h4>
          <div class="cg-subs">${prinCards}</div>
        </section>
        <section class="cg-sec">
          <h4><span><i class="fa-solid fa-brain"></i> Доброкачественная Причуда Энграммы</span> <small>опциональный ролевой штрих</small>
            <span class="cg-sec-tools"><button type="button" class="cg-raw cg-tool" data-act="nec-roll-quirk"><i class="fa-solid fa-dice-d20"></i><span>Случайная</span></button></span>
          </h4>
          <div class="cg-subs">${quirkCards}</div>
        </section>`;
    }

    const d = nb.dynasty;
    const modEntries = Object.entries(nb.charMods || {}).filter(([, v]) => v);
    const curseNotes = [
      nb.curses.flayer > 0 ? `Свежеватель +${nb.curses.flayer}` : "",
      nb.curses.destroyer > 0 ? `Уничтожитель +${nb.curses.destroyer}` : "",
      nb.curses.degradation > 0 ? `Деградация +${nb.curses.degradation}` : ""
    ].filter(Boolean);

    const detailHtml = `<aside class="cg-detail cg-ael-detail cg-nec-detail" data-scroll-key="nec-origin-detail">
      <div class="cg-hero cg-nec-hero" style="--mc:${esc(d.accent || "#2ce67a")}">
        <span class="cg-nec-hero-crest"><img src="${esc(dynastyCrestUrl(d.id))}" alt="${esc(d.name)}" decoding="async"/></span>
        <div><h3>${esc(d.name)}</h3><p>${esc(d.capital || "")}${d.phaeron ? ` · ${esc(d.phaeron)}` : ""}</p></div>
      </div>
      <div class="cg-kpis">
        <span><small>Вечность</small><b>Inf.b${d.id === "ithakas" ? "+1" : ""}</b></span>
        <span><small>Принцип</small><b>${esc(nb.principle.name)}</b></span>
        ${nb.subraceXpCost ? `<span class="warn"><small>Субраса</small><b>−${nb.subraceXpCost} XP</b></span>` : ""}
      </div>
      <dl class="cg-dl">
        <dt>Аномалия</dt><dd>${esc(nb.subrace.name)}${nb.subraceChassis ? ` (${esc(nb.subraceChassis.name)})` : ""}</dd>
        <dt>Отголосок</dt><dd>${esc(nb.echo.name)}</dd>
        ${nb.quirk ? `<dt>Причуда</dt><dd>${esc(nb.quirk.name)}</dd>` : ""}
        <dt>Склонности</dt><dd>${esc((d.aptitudes || []).map(ruAptLabel).join(", ") || "—")}</dd>
        ${modEntries.length ? `<dt>Бонусы хар-к</dt><dd>${esc(modEntries.map(([k, v]) => `${CHARACTERISTICS[k]?.abbr || k} ${fmtSigned(v)}`).join(", "))}</dd>` : ""}
        ${nb.originSkills.length ? `<dt>Навыки</dt><dd>${esc(this.sheet._ruSkills(nb.originSkills.join(", ")))}</dd>` : ""}
        ${nb.originTalents.length ? `<dt>Таланты</dt><dd>${esc(ruTalentString(nb.originTalents.join(", ")))}</dd>` : ""}
        ${d.startingBonus ? `<dt>Стартовый дар</dt><dd>${esc(d.startingBonus)}</dd>` : ""}
        ${curseNotes.length ? `<dt>Проклятия</dt><dd>${esc(curseNotes.join(" · "))}</dd>` : ""}
      </dl>
      <div class="cg-boon ok">
        <h5><i class="fa-solid fa-scroll"></i>Кодекс «${esc(d.codeName || d.name)}»</h5>
        <p>${esc(d.code || "")}</p>
      </div>
    </aside>`;

    return `${banner}<div class="cg-split">
      <div class="cg-col">
        <div class="cg-chips">${tabChips}</div>
        ${tabBody}
      </div>
      ${detailHtml}
    </div>`;
  }

  /** Встроенный выбор Дисциплины Криптекологии (6 школ Конклавов) на этапе Архетипа. */
  _necronCryptekDisciplineBlockHtml() {
    if (!this.arch?.isCryptek) return "";
    const cur = this.S.necronDiscipline || "technomancy";
    const cards = NECRON_CRYPTEK_DISCIPLINES.map(disc => `<a class="cg-sub ${cur === disc.id ? "on" : ""}" data-nec-disc="${esc(disc.id)}" data-tooltip="${esc(disc.desc)}">
      <span class="cg-subhead"><b>${esc(disc.name)}</b>${cur === disc.id ? "<em>Выбрано</em>" : ""}</span>
      <small>${esc(disc.desc)}</small>
    </a>`).join("");
    return `<div class="cg-orig-pick cg-ael-picks">
      <h5><i class="fa-solid fa-atom"></i>Дисциплина Криптекологии (CR 1 · 2 Общих + 4 Конклавных техночары)</h5>
      <div class="cg-subs">${cards}</div>
    </div>`;
  }
}
