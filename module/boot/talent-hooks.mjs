// module/boot/talent-hooks.mjs
// Разовые правки актора при взятии/снятии таланта (реестр TALENT_MECH.onAdd):
// Sound Constitution — +1 к максимуму Ран за каждое взятие (стр. 66).
// Срабатывает только у пользователя, который добавил/удалил предмет.
import { TALENT_MECH } from "../constants/talent-mechanics.mjs";

function onAddFx(item) {
  if (item?.type !== "talent" || !item.parent || item.parent.documentName !== "Actor") return null;
  const en = String(item.name).split(" / ")[0].replace(/\s*\(.*\)\s*$/, "").trim();
  return TALENT_MECH[en]?.onAdd || null;
}

async function applyOnAdd(item, sign) {
  const fx = onAddFx(item);
  if (!fx) return;
  const a = item.parent;
  const upd = {};
  const notes = [];
  if (fx.woundsMax) {
    const d = sign * fx.woundsMax;
    const baseMax = Number(a._source?.system?.wounds?.max ?? a.system.wounds?.max) || 0;
    const nextBase = Math.max(0, baseMax + d);
    const derivedMax = nextBase + (Number(a.system.woundsBonusTotal) || 0);
    upd["system.wounds.max"] = nextBase;
    const cur = Number(a.system.wounds?.value) || 0;
    upd["system.wounds.value"] = sign > 0 ? cur + d : Math.min(cur, derivedMax);
    notes.push(`максимум Ран ${d > 0 ? "+" : ""}${d}`);
  }
  if (fx.psyRating) {
    const d = sign * fx.psyRating;
    const nextPR = Math.max(0, (Number(a.system.psyker?.rating) || 0) + d);
    upd["system.psyker.rating"] = nextPR;
    if (sign > 0 && nextPR > 0) upd["system.isPsyker"] = true;
    notes.push(`бPR ${d > 0 ? "+" : ""}${d}`);
  }
  if (!Object.keys(upd).length) return;
  await a.update(upd);
  ui.notifications.info(`${a.name}: ${item.name.split(" / ").pop()} — ${notes.join(", ")}.`);
}

Hooks.on("createItem", (item, _o, userId) => { if (userId === game.user.id) applyOnAdd(item, +1); });
Hooks.on("deleteItem", (item, _o, userId) => { if (userId === game.user.id) applyOnAdd(item, -1); });
