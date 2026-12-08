// module/apps/chargen/pick-helpers.mjs
// Общие вспомогательные функции для выборов, родного мира и сброса полей происхождения Аэльдари.

export const GROUP_SKILL_EN_SET = new Set([
  "Common Lore", "Forbidden Lore", "Scholastic Lore",
  "Linguistics", "Navigation", "Operate", "Trade"
]);

export function clearPrefixedPicks(map, prefix) {
  if (!map || typeof map !== "object") return;
  for (const k of Object.keys(map)) {
    if (k.startsWith(prefix)) delete map[k];
  }
}

export function setPickSlot(targetMap, specId, slot, value) {
  const arr = Array.isArray(targetMap[specId]) ? [...targetMap[specId]] : (targetMap[specId] ? [targetMap[specId]] : []);
  arr[slot] = value;
  targetMap[specId] = arr;
}

export function ensureHomeworldState(S) {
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

export function resetAeldariOriginFields(S, { keepPast = false } = {}) {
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

export function addCustomHomeworldLore(app) {
  const hw = ensureHomeworldState(app.S);
  const grpEl = app.element?.querySelector("[data-hw-lore-group]");
  const inpEl = app.element?.querySelector("[data-hw-lore-custom]");
  const grp = grpEl?.value === "forbiddenLore" ? "forbiddenLore" : "scholasticLore";
  const spec = String(inpEl?.value || "").trim();
  if (!spec) return;
  const val = `${grp}:${spec}`;
  hw.friendlyLores ||= [];
  if (hw.friendlyLores.includes(val)) {
    if (inpEl) inpEl.value = "";
    return;
  }
  const maxPicks = app._homeworldResearchInfo?.().maxPicks ?? 6;
  if (hw.friendlyLores.length >= maxPicks) {
    ui.notifications?.warn(`Достигнут лимит дружественных специализаций (${maxPicks}).`);
    return;
  }
  hw.friendlyLores.push(val);
  if (inpEl) inpEl.value = "";
  return app.render();
}

export function updateTrainingWild(app, input) {
  const S = app.S, skill = input.dataset.skillWild != null;
  const raw = skill ? input.dataset.skillWild : input.dataset.talentWild;
  if (raw == null) return false;
  const [index, slot] = raw.split(":").map(Number);
  const target = skill ? S.skillChoices : S.talentChoices;
  (target[index] ||= [])[slot] = input.value;
  return true;
}
