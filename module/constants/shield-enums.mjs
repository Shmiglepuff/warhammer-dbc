// module/constants/shield-enums.mjs
// Лёгкие перечисления силовых щитов (вынесены из shields.mjs, чтобы рантайм не тянул 2.5 МБ каталога).
export const SHIELD_NATURES = {
  technological: "Технологический",
  warp:          "Чародейский"
};

export const SHIELD_TYPES = {
  dome:        "Купол",
  deflector:   "Дефлектор",
  penetrating: "Сквозной"
};

export const SHIELD_STATUS = {
  inactive:   { label: "Выключен",   icon: "🔴", css: "shield-off"      },
  active:     { label: "Активен",    icon: "🟢", css: "shield-active"   },
  overloaded: { label: "Перегружен", icon: "🟡", css: "shield-overload" },
  damaged:    { label: "Повреждён",  icon: "⚠️", css: "shield-damaged"  }
};
