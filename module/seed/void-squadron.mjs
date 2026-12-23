// World documents belong to the GM who explicitly confirmed squadron creation.
import { buildVoidAdversary, buildVoidAdversaries, buildVoidSquadron, selectVoidSquadron, rollOrkUpgrades } from "./libraries/void-adversaries.mjs";

export async function createVoidSquadron(roll) {
  if(!game.user?.isGM) throw new Error("Создание эскадры доступно ведущему.");
  const result=roll ?? (await new Roll("1d10").evaluate()).total;
  const ships=buildVoidSquadron(result);
  const group=selectVoidSquadron(result);
  const actors=await Actor.createDocuments(ships);
  globalThis.ui?.notifications?.info?.("Книга Пустоты · 1d10 = "+result+" · "+group.name+" · кораблей создано "+actors.length);
  return actors;
}
export function registerVoidFleetAPI() {
  game.warhammerDBC.voidFleet={buildVoidAdversary,buildVoidAdversaries,buildVoidSquadron,selectVoidSquadron,createVoidSquadron,rollOrkUpgrades};
  return game.warhammerDBC.voidFleet;
}
