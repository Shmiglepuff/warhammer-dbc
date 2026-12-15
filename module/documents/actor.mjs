// module/documents/actor.mjs
import { prepareShipData } from "../data/derived/ship.mjs";
import { prepareVehicleData } from "../data/derived/vehicle.mjs";
import { prepareStarSystemData } from "../data/derived/star-system.mjs";
import { prepareHordeData } from "../data/derived/horde.mjs";
import { prepareCharacterData } from "../data/derived/character.mjs";

const RESTORE_DEFAULT_PICT = Object.freeze({
  "systems/warhammer-dbc/assets/rogue-trader/icons/rt-aquila.webp":        "systems/warhammer-dbc/assets/actor-icons/character.svg",
  "systems/warhammer-dbc/assets/rogue-trader/icons/rt-ship-imperial.webp": "systems/warhammer-dbc/assets/actor-icons/ship.svg",
  "systems/warhammer-dbc/assets/rogue-trader/icons/rt-horde-swarm.webp":   "systems/warhammer-dbc/assets/actor-icons/horde.svg",
  "systems/warhammer-dbc/assets/rogue-trader/icons/rt-vehicle-tank.webp":  "systems/warhammer-dbc/assets/actor-icons/vehicle.svg"
});

function _readPath(obj, dotPath) {
  if (!obj || typeof obj !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, dotPath)) return obj[dotPath];
  const parts = dotPath.split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object" || !Object.prototype.hasOwnProperty.call(cur, p)) return undefined;
    cur = cur[p];
  }
  return cur;
}

function _writePath(obj, dotPath, value) {
  if (!obj || typeof obj !== "object") return;
  if (Object.prototype.hasOwnProperty.call(obj, dotPath)) {
    obj[dotPath] = value;
    return;
  }
  const parts = dotPath.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function _resolveNextFlag(actor, changed, flagName) {
  const direct = _readPath(changed, `flags.warhammer-dbc.${flagName}`);
  if (direct !== undefined) return Boolean(direct);
  const unset = _readPath(changed, `flags.warhammer-dbc.-=${flagName}`);
  if (unset !== undefined) return false;
  return Boolean(actor.getFlag?.("warhammer-dbc", flagName) || actor.flags?.["warhammer-dbc"]?.[flagName]);
}

/**
 * Расовые замки статов в _preCreate/_preUpdate (Ответвления):
 *  • Арлекин (Will of Cegorach, #2788): Cor заблокирована на 0.
 *  • Друкхари (Druchiiten, #56): Безумие заблокировано на 0.
 * Можно обойти явным флагом `options.whAllowLockedStat === true` или `options.overrideStatLock === true`,
 * либо флагом актёра `flags.warhammer-dbc.allowCorOverride` / `allowInsOverride` (в т.ч. в том же `changed`).
 */
export function enforceRaceStatLocks(actor, changed, options = {}) {
  if (!actor || actor.type !== "character" || !changed || typeof changed !== "object") return changed;
  if (options?.whAllowLockedStat || options?.overrideStatLock || options?.allowRaceStatOverride) return changed;

  const nextRace = _readPath(changed, "system.race") ?? actor.system?.race;
  const allowCorOverride = _resolveNextFlag(actor, changed, "allowCorOverride");
  const allowInsOverride = _resolveNextFlag(actor, changed, "allowInsOverride");

  if (nextRace === "harlequin" && !allowCorOverride) {
    const corNew = _readPath(changed, "system.corruption.value");
    if (corNew !== undefined && Number(corNew) > 0) {
      _writePath(changed, "system.corruption.value", 0);
    } else if (_readPath(changed, "system.race") === "harlequin" && (Number(actor.system?.corruption?.value) || 0) > 0) {
      _writePath(changed, "system.corruption.value", 0);
    }
  }
  if (nextRace === "drukhari" && !allowInsOverride) {
    const insNew = _readPath(changed, "system.insanity.value");
    if (insNew !== undefined && Number(insNew) > 0) {
      _writePath(changed, "system.insanity.value", 0);
    } else if (_readPath(changed, "system.race") === "drukhari" && (Number(actor.system?.insanity?.value) || 0) > 0) {
      _writePath(changed, "system.insanity.value", 0);
    }
  }
  return changed;
}

const BaseActor = globalThis.Actor ?? class {};
const _rollDataInFlight = new Set();

export class WarhammerActor extends BaseActor {
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate?.(data, options, user);
    if (allowed === false) return false;
    const docType = this.type ?? data?.type;
    if (docType === "character") {
      const corCur = Number(_readPath(data, "system.corruption.value") ?? this.system?.corruption?.value) || 0;
      const insCur = Number(_readPath(data, "system.insanity.value") ?? this.system?.insanity?.value) || 0;
      const patch = {
        system: {
          race: _readPath(data, "system.race") ?? this.system?.race,
          corruption: { value: corCur },
          insanity: { value: insCur }
        }
      };
      const corOv = _readPath(data, "flags.warhammer-dbc.allowCorOverride");
      const insOv = _readPath(data, "flags.warhammer-dbc.allowInsOverride");
      if (corOv !== undefined) _writePath(patch, "flags.warhammer-dbc.allowCorOverride", corOv);
      if (insOv !== undefined) _writePath(patch, "flags.warhammer-dbc.allowInsOverride", insOv);
      const actorView = {
        type: "character",
        system: this.system,
        flags: this.flags,
        getFlag: typeof this.getFlag === "function" ? this.getFlag.bind(this) : undefined
      };
      enforceRaceStatLocks(actorView, patch, options);
      const updates = {};
      if (corCur > 0 && patch.system.corruption.value === 0) updates["system.corruption.value"] = 0;
      if (insCur > 0 && patch.system.insanity.value === 0) updates["system.insanity.value"] = 0;
      if (Object.keys(updates).length) {
        if (typeof this.updateSource === "function") {
          this.updateSource(updates);
        } else if (data && typeof data === "object") {
          for (const [k, v] of Object.entries(updates)) _writePath(data, k, v);
        }
      }
    }
    return allowed;
  }

  async _preUpdate(changed, options, user) {
    enforceRaceStatLocks(this, changed, options);
    return super._preUpdate?.(changed, options, user);
  }

  prepareData() { super.prepareData?.(); }
  prepareBaseData() {
    super.prepareBaseData?.();
    if (RESTORE_DEFAULT_PICT[this.img]) this.img = RESTORE_DEFAULT_PICT[this.img];
  }

  /** Данные для формул: тай-брейк инициативы по A и безопасные нули (с защитой от циклов техники). */
  getRollData(visited = new Set()) {
    const seen = visited instanceof Set ? visited : new Set();
    const data = super.getRollData?.() ?? {};
    data.initiative    ??= 0;
    data.initiativeMod ??= 0;
    data.initTie = (Number(this.system?.characteristics?.ag?.total) || 0) / 100;
    // Техника ходит на Инициативе водителя или пилота (нет их — командира, стрелка).
    if (this.type === "vehicle" && !seen.has(this) && !_rollDataInFlight.has(this)) {
      seen.add(this);
      _rollDataInFlight.add(this);
      try {
        const crew = Array.isArray(this.system?.stations) ? this.system.stations : [];
        const seat = ["driver", "pilot", "commander", "gunner"]
          .map(r => crew.find(s => s?.role === r && (s.uuid || s.actorUuid || s.actorId)))
          .find(Boolean);
        const seatUuid = seat?.uuid || seat?.actorUuid || "";
        let op = null;
        try {
          op = (seatUuid && typeof globalThis.fromUuidSync === "function") ? globalThis.fromUuidSync(seatUuid) : null;
        } catch { op = null; }
        if (!op && seat?.actorId) op = globalThis.game?.actors?.get?.(seat.actorId) || null;
        op = op?.actor ?? op;
        if (op && op !== this && !seen.has(op) && !_rollDataInFlight.has(op) && typeof op.getRollData === "function") {
          const d = op.getRollData(seen);
          data.initiative = d?.initiative ?? 0;
          data.initiativeMod = d?.initiativeMod ?? 0;
          data.initTie = d?.initTie ?? 0;
        }
      } finally {
        _rollDataInFlight.delete(this);
      }
    }
    return data;
  }

  _prepareShipData(system = this.system) { return prepareShipData(this, system); }
  _prepareStarSystemData(system = this.system) { return prepareStarSystemData(this, system); }
  _prepareHordeData(system = this.system) { return prepareHordeData(this, system); }
  _prepareVehicleData(system = this.system) { return prepareVehicleData(this, system); }

  prepareDerivedData() {
    const system = this.system;
    switch (this.type) {
      case "ship":       return prepareShipData(this, system);
      case "vehicle":    return prepareVehicleData(this, system);
      case "starSystem": return prepareStarSystemData(this, system);
      case "horde":      return prepareHordeData(this, system);
      default:           return prepareCharacterData(this, system);
    }
  }
}
