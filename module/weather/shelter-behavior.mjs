// module/weather/shelter-behavior.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Нативное поведение региона Foundry v13–v14: «Укрытие от погоды (Warhammer DBC)».
//  Отключает проигрывание погодных частиц внутри области (здания, бункеры,
//  помещения) и опционально снимает авто-штрафы погоды, тьмы и радиации.
// ════════════════════════════════════════════════════════════════════════════

import { SHELTER_BEHAVIOR_TYPE } from "../constants/weather-fx.mjs";

function _notifyShelterChanged() {
  try { globalThis.Hooks?.callAll?.("warhammerDbc.weatherShelterChanged"); } catch { /* ignore */ }
}

/**
 * Создаёт класс WeatherShelterRegionBehaviorType на базе нативного RegionBehaviorType
 * (безопасно для Node-тестов без рантайма Foundry).
 */
export function createWeatherShelterBehaviorClass() {
  const Base = globalThis.foundry?.data?.regionBehaviors?.RegionBehaviorType;
  const fields = globalThis.foundry?.data?.fields;
  const REGION_EVENTS = globalThis.CONST?.REGION_EVENTS || {
    BEHAVIOR_VIEWED: "behaviorViewed",
    BEHAVIOR_UNVIEWED: "behaviorUnviewed",
    TOKEN_ENTER: "tokenEnter",
    TOKEN_EXIT: "tokenExit"
  };

  if (!Base || !fields) {
    return class WeatherShelterRegionBehaviorStub {
      static defineSchema() { return {}; }
    };
  }

  return class WeatherShelterRegionBehaviorType extends Base {
    static LOCALIZATION_PREFIXES = ["BEHAVIOR.TYPES.weatherShelter", "BEHAVIOR.TYPES.base"];

    static defineSchema() {
      return {
        suppressVisual: new fields.BooleanField({
          initial: true,
          label: "BEHAVIOR.TYPES.weatherShelter.FIELDS.suppressVisual.label",
          hint: "BEHAVIOR.TYPES.weatherShelter.FIELDS.suppressVisual.hint"
        }),
        suppressPenalties: new fields.BooleanField({
          initial: true,
          label: "BEHAVIOR.TYPES.weatherShelter.FIELDS.suppressPenalties.label",
          hint: "BEHAVIOR.TYPES.weatherShelter.FIELDS.suppressPenalties.hint"
        }),
        suppressDarkness: new fields.BooleanField({
          initial: false,
          label: "BEHAVIOR.TYPES.weatherShelter.FIELDS.suppressDarkness.label",
          hint: "BEHAVIOR.TYPES.weatherShelter.FIELDS.suppressDarkness.hint"
        }),
        radShield: new fields.NumberField({
          initial: 0,
          min: 0,
          max: 10,
          integer: true,
          nullable: false,
          label: "BEHAVIOR.TYPES.weatherShelter.FIELDS.radShield.label",
          hint: "BEHAVIOR.TYPES.weatherShelter.FIELDS.radShield.hint"
        }),
        label: new fields.StringField({
          initial: "",
          blank: true,
          label: "BEHAVIOR.TYPES.weatherShelter.FIELDS.label.label",
          hint: "BEHAVIOR.TYPES.weatherShelter.FIELDS.label.hint"
        })
      };
    }

    static async #onViewed() {
      // Также подключаем нативное стирание базовой погоды Foundry, если она активна
      try {
        if (this.suppressVisual && this.region?.object && globalThis.canvas?.weather?.suppression) {
          const RegionMesh = globalThis.foundry?.canvas?.placeables?.regions?.RegionMesh;
          if (RegionMesh && !globalThis.canvas.weather.suppression.getChildByName(this.behavior.uuid)) {
            const mesh = new RegionMesh(this.region.object);
            mesh.name = this.behavior.uuid;
            mesh.blendMode = globalThis.PIXI?.BLEND_MODES?.ERASE;
            globalThis.canvas.weather.suppression.addChild(mesh);
          }
        }
      } catch { /* ignore */ }
      _notifyShelterChanged();
    }

    static async #onUnviewed() {
      try {
        const mesh = globalThis.canvas?.weather?.suppression?.getChildByName?.(this.behavior.uuid);
        mesh?.destroy?.();
      } catch { /* ignore */ }
      _notifyShelterChanged();
    }

    static events = {
      [REGION_EVENTS.BEHAVIOR_VIEWED]: WeatherShelterRegionBehaviorType.#onViewed,
      [REGION_EVENTS.BEHAVIOR_UNVIEWED]: WeatherShelterRegionBehaviorType.#onUnviewed
    };
  };
}

/** Регистрирует системное поведение региона `weatherShelter` в CONFIG.RegionBehavior. */
export function registerWeatherShelterBehavior() {
  const cfg = globalThis.CONFIG?.RegionBehavior;
  if (!cfg) return false;
  const Cls = createWeatherShelterBehaviorClass();
  cfg.dataModels ??= {};
  cfg.typeIcons ??= {};
  cfg.typeLabels ??= {};
  cfg.typeHints ??= {};
  cfg.dataModels[SHELTER_BEHAVIOR_TYPE] = Cls;
  cfg.typeIcons[SHELTER_BEHAVIOR_TYPE] = "fa-solid fa-house-chimney-crack";
  cfg.typeLabels[SHELTER_BEHAVIOR_TYPE] = "TYPES.RegionBehavior.weatherShelter";
  cfg.typeHints[SHELTER_BEHAVIOR_TYPE] = "BEHAVIOR.TYPES.weatherShelter.hint";
  return true;
}
