// module/sheets/helpers/conditions.mjs
// Определения состояний персонажа и сборка списка активных состояний для листа.

import { condIconHTML, CONDITION_ICONS } from "../../constants/condition-icons.mjs";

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
  crippling:      { label: "Калечение",       icon: "🦯", hasLevel: false, levelField: null,                 css: "cond-crippling"      },
  addicted:       { label: "Зависимость",     icon: "💊", hasLevel: false, levelField: null,                 css: "cond-addicted"       },
  frenzied:       { label: "Ярость",          icon: "🔥", hasLevel: false, levelField: null,                 css: "cond-frenzied"       },
  helpless:       { label: "Беспомощен",      icon: "⛓️", hasLevel: false, levelField: null,                 css: "cond-helpless",  color: "#ff8a8a" },
  stupor:         { label: "Ступор",          icon: "😶", hasLevel: false, levelField: null,                 css: "cond-stupor",    color: "#c9a8ff" },
  nullField:      { label: "Нуль-поле",       icon: "🚫", hasLevel: false, levelField: null,                 css: "cond-nullfield", color: "#8fd0ff" }
};

// Прикрепляем SVG-глиф и цвет к каждому состоянию (замена эмодзи).
for (const [key, def] of Object.entries(CONDITIONS_DEF)) {
  def.svg   = condIconHTML(key);
  def.color = CONDITION_ICONS[key]?.color || def.color || "#8fe8b0";
}

/** Собрать массив активных состояний персонажа для отображения в шапке и вкладке Тело. */
export function buildActiveConditions(system) {
  const conds  = system.conditions || {};
  const result = [];

  for (const [key, def] of Object.entries(CONDITIONS_DEF)) {
    if (!conds[key]) continue;
    result.push({
      key,
      label:    def.label,
      icon:     def.icon,
      svg:      def.svg,
      color:    def.color,
      css:      def.css,
      hasLevel: def.hasLevel,
      level:    def.hasLevel && def.levelField ? (conds[def.levelField] ?? 0) : null
    });
  }

  return result;
}
