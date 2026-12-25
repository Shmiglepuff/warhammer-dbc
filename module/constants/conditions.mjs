// module/constants/conditions.mjs
// Канонические определения состояний персонажа (листовой модуль, общий для combat/helpers/sheets).

import { condIconHTML, CONDITION_ICONS } from "./condition-icons.mjs";

const EXTRA_CONDITION_SVG_BODIES = {
  grappled: `<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.2" cy="4.2" r="1.7"/><circle cx="10.8" cy="4.2" r="1.7"/><path d="M3.2 13.5V9.2L5.5 7.4L8 9.2L10.5 7.4L12.8 9.2V13.5"/><path d="M5.2 9.4H10.8"/></g>`
};

// ── Определение всех состояний ────────────────────────────────────────────────
export const CONDITIONS_DEF = {
  bleeding:       { label: "Кровотечение",    icon: "🩸", hasLevel: true,  levelField: "bleedingLevel",      css: "cond-bleeding"       },
  haemorrhaging:  { label: "Обескровливание", icon: "💔", hasLevel: true,  levelField: "haemorrhagingLevel", css: "cond-haemorrhaging"  },
  stunned:        { label: "Оглушение",       icon: "💫", hasLevel: true,  levelField: "stunnedRounds",      css: "cond-stunned"        },
  fatigued:       { label: "Усталость",       icon: "😓", hasLevel: true,  levelField: "fatiguedLevel",      css: "cond-fatigued"       },
  poisoned:       { label: "Отравление",      icon: "☠️", hasLevel: false, levelField: null,                 css: "cond-poisoned"       },
  prone:          { label: "Повален",         icon: "🧎", hasLevel: false, levelField: null,                 css: "cond-prone"          },
  unconscious:    { label: "Без сознания",    icon: "😵", hasLevel: false, levelField: null,                 css: "cond-unconscious"    },
  blinded:        { label: "Ослеплён",        icon: "🙈", hasLevel: true,  levelField: "blindedRounds",      css: "cond-blinded"        },
  deafened:       { label: "Оглох",           icon: "🔇", hasLevel: false, levelField: null,                 css: "cond-deafened"       },
  burning:        { label: "Горение",         icon: "🔥", hasLevel: true,  levelField: "burningLevel",       css: "cond-burning"        },
  radiation:      { label: "Радиация",        icon: "☢️", hasLevel: true,  levelField: "radiationLevel",     css: "cond-radiation"      },
  hallucinogenic: { label: "Галлюцинации",    icon: "🌀", hasLevel: false, levelField: null,                 css: "cond-hallucinogenic" },
  pinned:         { label: "Подавление",      icon: "📌", hasLevel: false, levelField: null,                 css: "cond-pinned"         },
  crippling:      {
    label: "Увечье",
    icon: "🦯",
    hasLevel: true,
    levelField: "cripplingRating",
    css: "cond-crippling",
    color: "#d9534f",
    hint: "Увечье (Crippling X): при трате ≥2 ОД за Ход получает X непоглощаемого урона до оказания Первой Помощи."
  },
  addicted:       { label: "Зависимость",     icon: "💊", hasLevel: false, levelField: null,                 css: "cond-addicted"       },
  frenzied:       { label: "Ярость",          icon: "🔥", hasLevel: false, levelField: null,                 css: "cond-frenzied"       },
  helpless:       { label: "Беспомощен",      icon: "⛓️", hasLevel: false, levelField: null,                 css: "cond-helpless",  color: "#ff8a8a" },
  stupor:         { label: "Ступор",          icon: "😶", hasLevel: false, levelField: null,                 css: "cond-stupor",    color: "#c9a8ff" },
  nullField:      { label: "Нуль-поле",       icon: "🚫", hasLevel: false, levelField: null,                 css: "cond-nullfield", color: "#8fd0ff" },
  grappled:       {
    label: "В Захвате",
    icon: "🤼",
    hasLevel: false,
    levelField: null,
    css: "cond-grappled",
    color: "#d99b43",
    hint: "В Захвате (Борьба): нельзя двигаться, −20 к действиям вне Борьбы; вырваться — встречный S/A (Атлетика/Акробатика)."
  }
};

// Прикрепляем SVG-глиф и цвет к каждому состоянию (замена эмодзи).
for (const [key, def] of Object.entries(CONDITIONS_DEF)) {
  const color = def.color || CONDITION_ICONS[key]?.color || "#8fe8b0";
  def.color = color;
  const baseSvg = condIconHTML(key);
  if (baseSvg) {
    def.svg = CONDITION_ICONS[key]?.color && CONDITION_ICONS[key].color !== color
      ? baseSvg.replace(`color:${CONDITION_ICONS[key].color}`, `color:${color}`)
      : baseSvg;
  } else if (EXTRA_CONDITION_SVG_BODIES[key]) {
    def.svg = `<span class="wh-cond-ico" style="color:${color};width:16px;height:16px;">`
            + `<svg viewBox="0 0 16 16" width="16" height="16" xmlns="http://www.w3.org/2000/svg">${EXTRA_CONDITION_SVG_BODIES[key]}</svg>`
            + `</span>`;
  } else {
    def.svg = "";
  }
}
