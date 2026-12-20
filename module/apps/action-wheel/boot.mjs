// module/apps/action-wheel/boot.mjs
// Лёгкий загрузчик Колеса действий: регистрирует 2 клиентские настройки и перехват ПКМ
// на TokenHUD, а весь рендерер и генераторы секторов (~87 КБ, 7 файлов + 18 глобальных
// хуков) подгружает лениво при первом ПКМ по своему токену.

import { ensureStyles } from "../../helpers/lazy-css.mjs";

const SYS = "warhammer-dbc";
const CHAR_TYPES = new Set(["character", "daemon", "demonPrince"]);

let _mod = null;
let _loading = null;

async function _loadWheel() {
  if (_mod) return _mod;
  if (!_loading) {
    _loading = Promise.all([ensureStyles(["action-wheel", "action-wheel-rt"]), import("./controller.mjs")])
      .then(([, m]) => {
        _mod = m;
        m.ensureWheelHooks();
        return m;
      })
      .catch(err => {
        _loading = null;
        throw err;
      });
  }
  return _loading;
}

function shouldOpenWheel(token) {
  if (_mod?.isWheelBypassed?.()) return false;
  try { if (!game.settings.get(SYS, "actionWheel")) return false; } catch { return false; }
  if (game.keyboard?.isModifierActive?.("Shift")) return false;
  const a = token?.actor;
  return !!a && a.isOwner && (CHAR_TYPES.has(a.type) || a.type === "ship" || a.type === "vehicle");
}

export function registerActionWheel() {
  if (!game.settings?.settings?.has?.(`${SYS}.actionWheel`)) {
    game.settings.register(SYS, "actionWheel", {
      name: "Колесо действий вместо меню токена",
      hint: "ПКМ по токену персонажа, корабля или техники открывает полупрозрачное радиальное колесо действий. Стандартное меню Foundry — Shift+ПКМ или «Ещё → Меню Foundry».",
      scope: "client",
      config: true,
      type: Boolean,
      default: true
    });
  }
  if (!game.settings?.settings?.has?.(`${SYS}.actionWheelMultiToken`)) {
    game.settings.register(SYS, "actionWheelMultiToken", {
      name: "Колесо действий: массовые команды для выделенных токенов",
      hint: "Кнопки «В бой», «Скрыть/Показать» и «Цель» в секторе «Ещё» срабатывают сразу на все выделенные токены.",
      scope: "client",
      config: true,
      type: Boolean,
      default: true,
      onChange: () => { _mod?.refreshWheelIfOpen?.(); }
    });
  }

  const C = CONFIG.Token?.hudClass ?? foundry.applications?.hud?.TokenHUD;
  if (!C || C.prototype._whWheel) return;
  const orig = C.prototype.bind;
  let bindSeq = 0;
  C.prototype.bind = async function (object, ...rest) {
    const seq = ++bindSeq;
    if (shouldOpenWheel(object)) {
      try { await this.close?.(); } catch { /* ignore */ }
      try {
        const m = await _loadWheel();
        if (seq !== bindSeq || !object?.actor) return this;
        m.openWheel(object);
      } catch (err) {
        console.error("warhammer-dbc | action-wheel load:", err);
        if (seq !== bindSeq) return this;
        return await orig.call(this, object, ...rest);
      }
      return this;
    }
    _mod?.clearWheelBypass?.();
    return await orig.call(this, object, ...rest);
  };
  C.prototype._whWheel = true;
}
