// module/boot/dice-tray.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)

// ── Встроенный трей костей (замена модулю Dice Tray) ───────────────────────────
const WH_DICE = [4, 6, 8, 10, 12, 20, 100];
const _dt = { pool: {}, qty: 1, mod: 0, keep: null };
let _dtRolling = false;
function _whDTFormula() {
  const parts = [];
  for (const d of WH_DICE) { const n = _dt.pool[d] || 0; if (n) parts.push(`${n}d${d}${_dt.keep || ""}`); }
  let f = parts.join(" + ");
  if (_dt.mod) f += (_dt.mod > 0 ? ` + ${_dt.mod}` : ` - ${Math.abs(_dt.mod)}`);
  return f;
}
function _whRenderTray(tray) {
  const formula = _whDTFormula();
  const fEl = tray.querySelector(".wh-dt-formula");
  if (fEl) fEl.textContent = formula || "— выберите кубы —";
  // Дубль формулы в заголовке — чтобы набранное было видно и в свёрнутом виде.
  const hEl = tray.querySelector(".wh-dt-head-formula");
  if (hEl) hEl.textContent = formula || "";
  const q = tray.querySelector(".wh-dt-qty"); if (q) q.textContent = "×" + _dt.qty;
  const m = tray.querySelector(".wh-dt-mod"); if (m) m.textContent = (_dt.mod >= 0 ? "+" : "") + _dt.mod;
  tray.querySelectorAll(".wh-dt-keep").forEach(b => b.classList.toggle("on", b.dataset.act === _dt.keep));
}
async function _whRollTray(tray) {
  if (_dtRolling) return;
  const f = _whDTFormula(); if (!f) return;
  _dtRolling = true;
  const rollBtn = tray.querySelector(".wh-dt-roll");
  if (rollBtn) rollBtn.disabled = true;
  try {
    const roll = new Roll(f);
    await roll.toMessage({ speaker: ChatMessage.getSpeaker(), flavor: "🎲 Бросок костей" });
    _dt.pool = {};
  } catch (e) {
    ui.notifications?.warn("Не удалось бросить: " + e.message);
  } finally {
    _dtRolling = false;
    if (rollBtn) rollBtn.disabled = false;
    _whRenderTray(tray);
  }
}
function _whBindTray(tray) {
  tray.addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    if (b.dataset.d) { _dt.pool[b.dataset.d] = (_dt.pool[b.dataset.d] || 0) + _dt.qty; }
    else switch (b.dataset.act) {
      case "qu": _dt.qty = Math.min(20, _dt.qty + 1); break;
      case "qd": _dt.qty = Math.max(1, _dt.qty - 1); break;
      case "mu": _dt.mod++; break;
      case "md": _dt.mod--; break;
      case "kh": _dt.keep = _dt.keep === "kh" ? null : "kh"; break;
      case "kl": _dt.keep = _dt.keep === "kl" ? null : "kl"; break;
      case "clear": _dt.pool = {}; _dt.mod = 0; _dt.keep = null; break;
      case "roll": _whRollTray(tray); return;
    }
    _whRenderTray(tray);
  });
}
function _whBuildTray() {
  const dice = WH_DICE.map(d => `<button class="wh-dt-die" data-d="${d}">d${d}</button>`).join("");
  const tray = document.createElement("div");
  // Лоток занимает много места над полем ввода, поэтому по умолчанию свёрнут:
  // видна только узкая полоска-заголовок. Состояние помним в localStorage.
  let collapsed = true;
  try { collapsed = localStorage.getItem("wh-dice-tray-collapsed") !== "0"; } catch { /* restricted storage */ }
  tray.className = "wh-dice-tray" + (collapsed ? " is-collapsed" : "");
  tray.innerHTML = `
    <div class="wh-dt-head" title="Свернуть/развернуть лоток кубов">
      <span class="wh-dt-caret">${collapsed ? "▸" : "▾"}</span>
      <span class="wh-dt-title">Кубы</span>
      <span class="wh-dt-head-formula"></span>
    </div>
    <div class="wh-dt-body">
    <div class="wh-dt-formula">— выберите кубы —</div>
    <div class="wh-dt-dice">${dice}</div>
    <div class="wh-dt-row">
      <span class="wh-dt-grp" title="кубов за клик">
        <button class="wh-dt-step" data-act="qd">−</button>
        <span class="wh-dt-qty">×1</span>
        <button class="wh-dt-step" data-act="qu">+</button>
      </span>
      <button class="wh-dt-keep" data-act="kh" title="оставить высший">KH</button>
      <button class="wh-dt-keep" data-act="kl" title="оставить низший">KL</button>
      <span class="wh-dt-grp" title="модификатор броска">
        <button class="wh-dt-step" data-act="md">−</button>
        <span class="wh-dt-mod">+0</span>
        <button class="wh-dt-step" data-act="mu">+</button>
      </span>
    </div>
    <div class="wh-dt-row wh-dt-row-actions">
      <button class="wh-dt-clear" data-act="clear" title="очистить">✕ Сброс</button>
      <button class="wh-dt-roll" data-act="roll">Бросок</button>
    </div>
    </div>`;
  // Сворачивание по клику на заголовок.
  tray.querySelector(".wh-dt-head")?.addEventListener("click", () => {
    const now = tray.classList.toggle("is-collapsed");
    tray.querySelector(".wh-dt-caret").textContent = now ? "▸" : "▾";
    try { localStorage.setItem("wh-dice-tray-collapsed", now ? "1" : "0"); } catch { /* restricted storage */ }
  });
  _whBindTray(tray);
  _whRenderTray(tray);
  return tray;
}
// Идемпотентный монтаж: трей должен жить ВНУТРИ панели чата в сайдбаре, над
// полем ввода. НЕ цепляемся к плавающему полю в #chat-notifications (оно висит
// над хотбаром/кнопками режима броска и перекрывает их).
function _whMountTray() {
  try {
    if (document.querySelector(".wh-dice-tray")) return;
    // Ищем поле ввода строго внутри панели чата (#chat / #chat-form), чтобы никогда не
    // внедряться в textarea Журналов, Макросов или листов, и не цепляться к #chat-notifications.
    const tas = [...document.querySelectorAll(
      "#chat #chat-message, #chat-form #chat-message, #chat textarea[name='chatmessage'], #chat-form textarea[name='chatmessage'], #chat .chat-input textarea, #chat-form textarea"
    )].filter(t => !t.closest("#chat-notifications, #chat-popout"));
    const ta = tas.find(t => t.closest("#sidebar")) || tas.find(t => t.closest("#chat, #chat-form"));
    if (!ta) return;
    const anchor = ta.closest("#chat-form, .chat-input, .chat-form") || ta;
    if (!anchor.parentElement) return;
    anchor.parentElement.insertBefore(_whBuildTray(), anchor);
  } catch (e) { console.warn("warhammer-dbc | dice tray", e); }
}
Hooks.on("renderChatLog", _whMountTray);
Hooks.on("renderChatInput", _whMountTray);
Hooks.on("renderSidebarTab", _whMountTray);
Hooks.on("renderSidebar", _whMountTray);
Hooks.on("collapseSidebar", () => setTimeout(_whMountTray, 50));
Hooks.once("ready", () => setTimeout(_whMountTray, 200));
