// module/constants/necro-implants.mjs
// ════════════════════════════════════════════════════════════════════════
//  Кибернетика Гробничных Миров — импланты Некрокузнеца (Liber Noctis, гл. VI).
//  Данные — из книги (tools/build_nightlords_data.py → nightlords-data.mjs).
//  Категория necrodermal → папка «Гробничная кибернетика (Некрокузнец)».
//  installed — место установки из «Справочника по слотам», подобранное так,
//  чтобы Хирургикон и фигура ТЕЛО сами нашли слот (classifyImplant).
// ════════════════════════════════════════════════════════════════════════
import { NL } from "./nightlords-data.mjs";

const IMG = "icons/svg/item-bag.svg";
const FX0 = {
  charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
  armourAll: 0, naturalArmour: 0, machine: 0,
  naturalArmourBody: 0, naturalArmourArms: 0,
  apAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
  tbAbsorption: 0, tbAbsorptionBody: 0,
  fearRating: 0, sizeMod: 0, sizeMin: 0, initMod: 0, speedMod: 0, woundsBonus: 0,
  flyer: 0, reactionsMod: 0
};
const SLOT = {
  "Лобная кора": "лобная кора, черепной узел",
  "Окулярная система": "окулярная система (глаз)",
  "Кровеносная система": "энергоканалы у сердца-реактора",
  "Скелет": "скелет (позвоночник, таз)",
  "Кожа": "подкожно, под слоем некродермиса",
  "Руки": "рука (предплечье, кисть)",
  "Механодендриты": "основание механодендрита",
  "Всё тело": "всё тело",
  "Прочее": "внутренняя полость грудной клетки"
};
// «Poor.Q: …; Good.Q: …; Best.Q: …» — отдельными строками для листа (plain text для textarea/esc).
const fmt = (t) => String(t).replace(/\s(Poor\.Q|Good\.Q|Best\.Q):/g, "\n$1:").trim();

export const NECRO_IMPLANTS = (NL.necroImplants || []).map(i => ({
  name: i.name, type: "implant", img: IMG,
  system: {
    category: "necrodermal", quality: "common", availability: Number(i.r) || 0, installed: SLOT[i.slot] || i.slot, book: "noctis",
    description: `R:${i.r}. Кибернетика Гробничных Миров (Liber Noctis, гл. VI). Только для носителей Симбиоза с Некродермисом; установка — Medicae−30 и Tech-Use+0 на синхронизацию. Уязвима к Haywire.`,
    effect: fmt(i.text), linkedWeapon: "", effects: { ...FX0, charBonuses: [], charValueBonuses: [] }
  }
}));
