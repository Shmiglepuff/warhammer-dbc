import { fittings } from "./fittings.mjs";
import { Form } from "./form.mjs";
import { paths } from "./paths.mjs";
import { facades } from "./facades.mjs";
import { relics } from "./relics.mjs";
import { machines } from "./machines.mjs";
import { decor } from "./decor.mjs";
import { skyKits } from "./sky.mjs";
const builders = { ...skyKits, ...paths, ...facades, ...relics, ...machines, ...decor };
export function createKit(definition, fine = false) {
  const b = new Form(definition, fine);
  const fn = builders[b.k];
  fn(b);
  if (fine) fittings(b);
  return b.finish();
}
