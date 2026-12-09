// module/apps/chargen/step-training-powers.mjs
// Тонкий фасад этапов IV–V мастера создания (Выучка, Психосилы, Техночудеса и Вера).

import { CharGenFaithMixin } from "./step-faith.mjs";
import { CharGenPowersMixin } from "./step-powers.mjs";
import { CharGenTrainingMixin } from "./step-training.mjs";

export { CharGenFaithMixin, CharGenPowersMixin, CharGenTrainingMixin };

export class CharGenTrainingPowersMixin {}

for (const Part of [CharGenFaithMixin, CharGenPowersMixin, CharGenTrainingMixin]) {
  const descriptors = Object.getOwnPropertyDescriptors(Part.prototype);
  delete descriptors.constructor;
  Object.defineProperties(CharGenTrainingPowersMixin.prototype, descriptors);
}
