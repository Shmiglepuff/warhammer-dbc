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

export class WarhammerActor extends Actor {
  prepareData() { super.prepareData(); }
  prepareBaseData() {
    super.prepareBaseData();
    if (RESTORE_DEFAULT_PICT[this.img]) this.img = RESTORE_DEFAULT_PICT[this.img];
  }

  /** Данные для формул: тай-брейк инициативы по A и безопасные нули. */
  getRollData() {
    const data = super.getRollData();
    data.initiative    ??= 0;
    data.initiativeMod ??= 0;
    data.initTie = (Number(this.system?.characteristics?.ag?.total) || 0) / 100;
    // Техника ходит на Инициативе водителя или пилота (нет их — командира, стрелка).
    if (this.type === "vehicle") {
      const crew = Array.isArray(this.system?.stations) ? this.system.stations : [];
      const seat = ["driver", "pilot", "commander", "gunner"].map(r => crew.find(s => s.role === r && (s.uuid || s.actorUuid))).find(Boolean);
      const seatUuid = seat?.uuid || seat?.actorUuid || "";
      let op = null;
      try { op = seatUuid ? fromUuidSync(seatUuid) : null; } catch (e) { op = null; }
      op = op?.actor ?? op;
      if (op && op !== this && op.getRollData) {
        const d = op.getRollData();
        data.initiative = d.initiative ?? 0; data.initiativeMod = d.initiativeMod ?? 0; data.initTie = d.initTie ?? 0;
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
