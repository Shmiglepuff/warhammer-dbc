// module/apps/chargen/step-origin-align.mjs
// Тонкий фасад этапов I–III мастера создания (Происхождение, Мировоззрение/Пути, Родные миры, Аэльдари, Архетип).

import { CharGenOriginMixin } from "./step-origin.mjs";
import { CharGenAlignLoyalistMixin } from "./step-align-loyalist.mjs";
import { CharGenHomeworldMixin } from "./step-homeworld.mjs";
import { CharGenAeldariOriginMixin } from "./step-aeldari-origin.mjs";

export {
  CharGenOriginMixin,
  CharGenAlignLoyalistMixin,
  CharGenHomeworldMixin,
  CharGenAeldariOriginMixin
};

export class CharGenOriginAlignMixin {}

for (const Part of [
  CharGenOriginMixin,
  CharGenAlignLoyalistMixin,
  CharGenHomeworldMixin,
  CharGenAeldariOriginMixin
]) {
  const descriptors = Object.getOwnPropertyDescriptors(Part.prototype);
  delete descriptors.constructor;
  Object.defineProperties(CharGenOriginAlignMixin.prototype, descriptors);
}
