// module/apps/cogitator/generator.mjs
// Быстрый процедурный генератор когитаторов.

import { esc } from "../../helpers/html.mjs";
import { COG_PRESETS, COG_SECURITY, generateCogitator } from "../cogitator-gen.mjs";
import { NS, FLAG, ensureCogRoot, refreshCogManager } from "./model.mjs";
import { safeCssColor } from "./render-text.mjs";
import { CogCast } from "./cast.mjs";
import { openCogitator } from "./console.mjs";

export async function quickGenerate() {
  const presets = Object.entries(COG_PRESETS).map(([k, p], i) => `
    <label class="cgq-preset" style="--pc:${esc(safeCssColor(p.theme.fg, "#33ff66"))}">
      <input type="radio" name="preset" value="${k}" ${i === 0 ? "checked" : ""}/>
      <span class="ic"><i class="fa-solid ${p.icon}"></i></span><b>${p.label}</b><small>${p.desc}</small>
    </label>`).join("");
  const sec = COG_SECURITY.map(s => `<option value="${s.key}" ${s.key === "mid" ? "selected" : ""}>${s.label} (${s.mod >= 0 ? "+" : ""}${s.mod} к взлому)</option>`).join("");
  const content = `<div class="cgq">
    <div class="cgq-presets">${presets}</div>
    <div class="cgq-row">
      <label>Название<input type="text" name="title" placeholder="авто"/></label>
      <label>Где стоит / владелец<input type="text" name="owner" placeholder="авто"/></label>
    </div>
    <div class="cgq-row">
      <label>Разделов<input type="range" name="pages" min="2" max="5" value="4"/><b>4</b></label>
      <label>Защита<select name="security">${sec}</select></label>
    </div>
    <div class="cgq-flags">
      <label><input type="checkbox" name="secret" checked/> Закрытые блоки ([ЗАБЛОКИРОВАНО], вскрываются взломом)</label>
      <label><input type="checkbox" name="password"/> Раздел под паролем</label>
      <label><input type="checkbox" name="damaged"/> Повреждён (скрапкод)</label>
      <label><input type="checkbox" name="access" checked/> Доступ игрокам</label>
      <label class="cast"><input type="checkbox" name="cast"/> <i class="fa-solid fa-tower-broadcast"></i> Сразу вывести всем на экран</label>
    </div>
  </div>`;
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Быстрый когитатор", icon: "fa-solid fa-bolt" },
    classes: ["warhammer-dbc", "wh-cgq-dlg"],
    position: { width: 640 },
    content,
    render: (_ev, dlg) => {
      const rng = dlg?.element?.querySelector?.('[name="pages"]');
      const out = rng?.nextElementSibling;
      if (rng && out) {
        out.textContent = rng.value;
        rng.addEventListener("input", () => { out.textContent = rng.value; });
      }
    },
    ok: {
      label: "Сгенерировать",
      icon: "fa-solid fa-bolt",
      callback: (_ev, btn) => {
        const f = btn.form; const v = n => f.elements[n];
        return {
          preset: f.querySelector("[name=preset]:checked")?.value || "imperial",
          title: v("title").value.trim(),
          owner: v("owner").value.trim(),
          pages: Number(v("pages").value),
          security: v("security").value,
          secret: v("secret").checked,
          password: v("password").checked,
          damaged: v("damaged").checked,
          access: v("access").checked,
          cast: v("cast").checked
        };
      }
    },
    rejectClose: false
  });
  if (!res) return null;
  try {
    const data = generateCogitator(res);
    const root = await ensureCogRoot();
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const j = await JournalEntry.create({
      name: "Когитатор: " + data.title,
      folder: root?.id || null,
      ownership: { default: res.access ? L.OBSERVER : L.NONE },
      flags: { [NS]: { [FLAG]: data } }
    });
    refreshCogManager();
    const app = openCogitator(j.id, false);
    if (res.cast) {
      await app._lastRenderPromise;
      CogCast.start(app);
      await app.render(false);
    } else {
      await app._lastRenderPromise;
    }
    if (data.password) ui.notifications.info(`Пароль закрытого раздела: ${data.password}`);
    return j;
  } catch (err) {
    console.error("warhammer-dbc | quickGenerate failed:", err);
    ui.notifications?.error("Не удалось создать или открыть когитатор — подробности в консоли.");
    return null;
  }
}
