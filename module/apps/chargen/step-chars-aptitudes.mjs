// module/apps/chargen/step-chars-aptitudes.mjs
// Тонкий фасад этапов VII–VIII мастера создания (Характеристики и Склонности).

import { CharGenCharsMixin } from "./step-chars.mjs";
import { CharGenAptitudesMixin } from "./step-aptitudes.mjs";

export { CharGenCharsMixin, CharGenAptitudesMixin };

export class CharGenCharsAptitudesMixin {}

for (const Part of [CharGenCharsMixin, CharGenAptitudesMixin]) {
  const descriptors = Object.getOwnPropertyDescriptors(Part.prototype);
  delete descriptors.constructor;
  Object.defineProperties(CharGenCharsAptitudesMixin.prototype, descriptors);
}
