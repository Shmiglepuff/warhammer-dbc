// module/apps/cogitator/generator.mjs
// Быстрый процедурный генератор когитаторов.

import { esc } from "../../helpers/html.mjs";
import { COG_PRESETS, COG_SECURITY, generateCogitator } from "../cogitator-gen.mjs";
import { NS, FLAG, ensureCogRoot, refreshCogManager } from "./model.mjs";
import { safeCssColor } from "./render-text.mjs";
import { CogCast } from "./cast.mjs";
import { openCogitator } from "./console.mjs";
import { addSceneCogPin } from "./scene-pins.mjs";

export async function quickGenerate(defaultPreset = "imperial") {
  const chosen = COG_PRESETS[defaultPreset] ? defaultPreset : "imperial";
  const presets = Object.entries(COG_PRESETS).map(([k, p]) => `
    <label class="cgq-preset" style="--pc:${esc(safeCssColor(p.theme.fg, "#33ff66"))}">
      <input type="radio" name="preset" value="${k}" ${k === chosen ? "checked" : ""}/>
      <span class="ic"><i class="fa-solid ${p.icon}"></i></span><b>${p.label}</b><small>${p.desc}</small>
    </label>`).join("");
  const sec = COG_SECURITY.map(s => `<option value="${s.key}" ${s.key === "mid" ? "selected" : ""}>${s.label} (${s.mod >= 0 ? "+" : ""}${s.mod} к взлому)</option>`).join("");
  const players = game.users.filter(u => !u.isGM)
    .map(u => `<label class="cgq-owner-chip"><input type="checkbox" name="ownerUserIds" value="${esc(u.id)}"/><span>${esc(u.name)}</span></label>`).join("");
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
    ${players ? `<div class="cgq-owners"><span class="cgq-owners-lbl">Владельцы (игроки, которые могут сами редактировать когитатор):</span><div class="cgq-owners-grid">${players}</div></div>` : ""}
    <div class="cgq-flags">
      <label><input type="checkbox" name="secret" checked/> Закрытые блоки ([ЗАБЛОКИРОВАНО], вскрываются взломом)</label>
      <label><input type="checkbox" name="password"/> Раздел под паролем</label>
      <label><input type="checkbox" name="damaged"/> Повреждён (скрапкод)</label>
      <label><input type="checkbox" name="access" checked/> Доступ всем игрокам (снимите для приватного личного)</label>
      <label><input type="checkbox" name="placeOnScene" ${canvas?.scene && chosen !== "diary" ? "checked" : ""}/> <i class="fa-solid fa-map-pin"></i> Сразу поставить кнопкой на текущей сцене</label>
      <label class="cast"><input type="checkbox" name="cast"/> <i class="fa-solid fa-tower-broadcast"></i> Сразу вывести всем на экран</label>
    </div>
  </div>`;
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Быстрый когитатор", icon: "fa-solid fa-bolt" },
    classes: ["warhammer-dbc", "wh-holo", "wh-cgq-dlg"],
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
          ownerUserIds: [...f.querySelectorAll('input[name="ownerUserIds"]:checked')].map(cb => cb.value).filter(Boolean),
          pages: Number(v("pages").value),
          security: v("security").value,
          secret: v("secret").checked,
          password: v("password").checked,
          damaged: v("damaged").checked,
          access: v("access").checked,
          placeOnScene: !!v("placeOnScene")?.checked,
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
    const ownership = { default: res.access ? L.OBSERVER : L.NONE };
    const owners = Array.isArray(res.ownerUserIds) ? res.ownerUserIds : [];
    for (const uid of owners) ownership[uid] = L.OWNER;
    if (owners.length && res.preset === "diary" && !res.access) ownership.default = L.NONE;
    const j = await JournalEntry.create({
      name: "Когитатор: " + data.title,
      folder: root?.id || null,
      ownership,
      flags: { [NS]: { [FLAG]: data } }
    });
    refreshCogManager();
    if (res.placeOnScene && canvas?.scene) {
      await addSceneCogPin(j.id);
    }
    const app = openCogitator(j.id, false);
    if (res.cast) {
      await app._lastRenderPromise;
      await CogCast.start(app);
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
