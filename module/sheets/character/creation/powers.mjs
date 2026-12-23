// module/sheets/character/creation/powers.mjs
// Выдача стартовых психосил, техночудес, сил навигатора и мутаций Дома Навигаторов.

import { NAVIGATOR_MUTATION_BY_KEY, navigatorHouseByKey } from "../../../constants/navigator-houses.mjs";
import { canGainNavigatorMutation, chooseNavigatorMutation, navigatorMutationKeys } from "../navigator-mutations.mjs";
import { techPowerXpCost } from "../../../constants/tech-powers-library.mjs";
import { packDocs } from "../../../helpers/pack-cache.mjs";

export class PowersCreationMixin {
  /** Психосилы из отдельного стартового резерва: на листе cost=0, исходная цена — во флаге. */
  async _grantCreationPsychicPowers(ids, source = "", budget = 1000) {
    const pack = game.packs?.get?.("warhammer-dbc.psychic-powers");
    if (!pack || !budget) return 0;
    const uniqueIds = [...new Set(ids || [])];
    if (!uniqueIds.length) return 0;
    const docs = (await Promise.allSettled(uniqueIds.map(id => pack.getDocument(id))))
      .map(r => r.status === "fulfilled" ? r.value : null);
    const existing = new Set(this.actor.items.filter(item => item.type === "psychicPower").map(item => item.name));
    const data = [];
    let spent = this.actor.items.reduce((sum, item) => sum + (Number(item.getFlag("warhammer-dbc", "creationPsyGrant.xp")) || 0), 0);
    for (const doc of docs) {
      if (!doc || doc.type !== "psychicPower" || existing.has(doc.name)) continue;
      const cost = Number(doc.system.cost) || 0;
      if (cost <= 0 || spent + cost > budget) continue;
      const itemData = doc.toObject();
      delete itemData._id;
      delete itemData.folder;
      delete itemData.sort;
      itemData.system.cost = 0;
      itemData.flags ||= {};
      itemData.flags["warhammer-dbc"] ||= {};
      itemData.flags["warhammer-dbc"].creationPsyGrant = { xp: cost, source };
      data.push(itemData);
      existing.add(doc.name);
      spent += cost;
    }
    return data.length ? (await this.actor.createEmbeddedDocuments("Item", data)).length : 0;
  }

  /** Техночудеса из отдельного стартового резерва XP: на листе cost=0, исходная цена — во флаге. */
  async _grantCreationTechPowers(ids, source = "", budget = 750) {
    const pack = game.packs?.get?.("warhammer-dbc.tech-powers");
    if (!pack || !budget) return 0;
    const uniqueIds = [...new Set(ids || [])];
    if (!uniqueIds.length) return 0;
    const docs = (await Promise.allSettled(uniqueIds.map(id => pack.getDocument(id))))
      .map(r => r.status === "fulfilled" ? r.value : null);
    const existing = new Set(this.actor.items.filter(item => item.type === "techPower").map(item => item.name));
    const data = [];
    let spent = this.actor.items.reduce((sum, item) => sum + (Number(item.getFlag("warhammer-dbc", "creationTechGrant.xp")) || 0), 0);
    for (const doc of docs) {
      if (!doc || doc.type !== "techPower" || existing.has(doc.name)) continue;
      const cost = techPowerXpCost(doc);
      if (cost <= 0 || spent + cost > budget) continue;
      const itemData = doc.toObject();
      delete itemData._id;
      delete itemData.folder;
      delete itemData.sort;
      itemData.system.cost = 0;
      itemData.flags ||= {};
      itemData.flags["warhammer-dbc"] ||= {};
      itemData.flags["warhammer-dbc"].creationTechGrant = { xp: cost, source };
      data.push(itemData);
      existing.add(doc.name);
      spent += cost;
    }
    return data.length ? (await this.actor.createEmbeddedDocuments("Item", data)).length : 0;
  }

  /** Фиксированные стартовые Силы навигатора: бесплатны, не создаются повторно. */
  async _grantCreationNavigatorPowers(names, source = "", testMods = {}) {
    const pack = game.packs?.get?.("warhammer-dbc.navigator-powers");
    if (!names?.length) return 0;
    const docs = pack ? await packDocs(pack.collection) : [];
    // При создании нового мира пак может ещё заполняться либо быть от старой редакции.
    let fallback;
    const existing = new Map(this.actor.items.filter(item => item.type === "navigatorPower").map(item => [item.name, item]));
    const data = [];
    const pendingUpdates = [];
    for (const name of [...new Set(names)]) {
      let doc = docs.find(item => item.type === "navigatorPower" && item.name === name);
      if (!doc) {
        fallback ??= (await import("../../../constants/navigator-powers.mjs")).NAVIGATOR_POWER_LIBRARY;
        doc = fallback.find(item => item.name === name);
      }
      if (!doc) continue;
      const testMod = Number(testMods?.[name]) || 0;
      const old = existing.get(doc.name);
      if (old) {
        // Если сила уже выдана генерацией, бонус Дома можно догрузить без дубля
        // и без повторного суммирования при следующем запуске мастера.
        const grant = old.getFlag("warhammer-dbc", "creationNavigatorGrant");
        const previous = Number(grant?.testMod) || 0;
        if (grant && previous !== testMod) {
          pendingUpdates.push({
            _id: old.id,
            "system.testMod": (Number(old.system.testMod) || 0) + testMod - previous,
            "flags.warhammer-dbc.creationNavigatorGrant.testMod": testMod
          });
        }
        continue;
      }
      const itemData = doc.toObject ? doc.toObject() : structuredClone(doc);
      delete itemData._id;
      delete itemData.folder;
      delete itemData.sort;
      const xp = Number(itemData.system.xpCost) || 0;
      itemData.system.xpCost = 0;
      itemData.system.testMod = (Number(itemData.system.testMod) || 0) + testMod;
      itemData.flags ||= {};
      itemData.flags["warhammer-dbc"] ||= {};
      itemData.flags["warhammer-dbc"].creationNavigatorGrant = { xp, source, testMod };
      data.push(itemData);
      existing.set(doc.name, null);
    }
    if (pendingUpdates.length) await this.actor.updateEmbeddedDocuments("Item", pendingUpdates);
    return data.length ? (await this.actor.createEmbeddedDocuments("Item", data)).length : 0;
  }

  /** Одна стартовая мутация Навигатора: броски и числовые эффекты фиксируются один раз. */
  async _grantCreationNavigatorMutation(mutation, house, roll = null, attempts = []) {
    if (!mutation || !house) return { created: false, traits: 0 };
    const old = this.actor.items.find(item => item.type === "mutation" &&
      (item.getFlag("warhammer-dbc", "navigatorMutation.key") === mutation.key || item.name === mutation.name));
    if (old) return { created: false, traits: 0, item: old };

    const updates = {}, rolls = {}, resolved = [];
    const effect = mutation.effect || {};
    const addChar = (key, delta) => {
      const path = `system.characteristics.${key}.base`;
      updates[path] = Math.max(0, (Number(this.actor.system.characteristics?.[key]?.base) || 0) + delta);
    };
    const rollD5 = async key => {
      const value = await this._rollWoundsFormula("1d5");
      rolls[key] = value;
      return value;
    };

    if (effect.kind === "skillsOrAgility") {
      const known = key => {
        const skill = this.actor.system.skills?.[key];
        return [skill?.rank, skill?.grantedRank].some(rank => rank && rank !== "untrained");
      };
      const acrobatics = known("acrobatics"), sleight = known("sleightOfHand");
      const missing = [];
      if (!acrobatics) missing.push("Acrobatics");
      if (!sleight) missing.push("Sleight of Hand");
      if (missing.length) await this._grantCreationSkills({ race: { skills: missing.join(", ") } });
      const bonus = (Number(acrobatics) + Number(sleight)) * 3;
      if (bonus) {
        addChar("ag", bonus);
        resolved.push(`Уже известные навыки заменены на +${bonus} A.`);
      }
    } else if (effect.kind === "transferD5") {
      const amount = await rollD5("transfer");
      addChar(effect.from, -amount);
      addChar(effect.to, amount);
      resolved.push(`Бросок 1d5: ${amount} — T −${amount}, A +${amount}.`);
    } else if (effect.kind === "withered") {
      for (const [key, delta] of Object.entries(effect.characteristics || {})) addChar(key, delta);
      resolved.push("S −10; SPD вдвое (учитывается автоматически).");
    } else if (effect.kind === "bloated") {
      const wounds = this.actor.system.wounds || {};
      const baseMax = Number(this.actor._source?.system?.wounds?.max ?? wounds.max) || 0;
      updates["system.wounds.max"] = baseMax + (Number(effect.wounds) || 0);
      updates["system.wounds.value"] = (Number(wounds.value) || 0) + (Number(effect.wounds) || 0);
      resolved.push("+5 Ран; действие Бег недоступно.");
    } else if (effect.kind === "characteristics") {
      for (const [key, delta] of Object.entries(effect.characteristics || {})) addChar(key, delta);
    } else if (effect.kind === "needleTeeth") {
      const amount = await rollD5("fel");
      addChar(effect.loseD5, -amount);
      resolved.push(`Бросок 1d5: F −${amount}.`);
    }

    if (Object.keys(updates).length) await this.actor.update(updates);
    const source = house.key === "corruption" ? "Порча · Мутации навигаторов" : `Дом Навигатора: ${house.name}`;
    const traits = await this._createTraitsFromList(mutation.traits || [], source);
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{
      name: mutation.name,
      type: "mutation",
      system: {
        benefit: [mutation.text, ...resolved].join(" "),
        source,
        roll: roll == null ? "Выбор" : String(roll),
        notes: "Книга Пустоты, стр. 154."
      },
      flags: { "warhammer-dbc": { navigatorMutation: { key: mutation.key, houseKey: house.key, roll, rolls, attempts } } }
    }]);
    return { created: true, traits, item };
  }

  /** Бонусы происхождения Дома: случайные/выбранные мутации и одноразовая Порча. */
  async _grantCreationNavigatorHouse(houseOrKey, mutationKey = "") {
    const house = typeof houseOrKey === "string" ? navigatorHouseByKey(houseOrKey) : houseOrKey;
    if (!house) return { mutations: 0, traits: 0, corruption: 0 };
    const flagged = this.actor.items.filter(item => item.type === "mutation" && item.getFlag("warhammer-dbc", "navigatorMutation"));
    const used = navigatorMutationKeys(this.actor.items);
    const selected = [];

    if (house.mutationChoices) {
      const have = flagged.filter(item => item.getFlag("warhammer-dbc", "navigatorMutation.houseKey") === house.key).length;
      if (have < 1) {
        const key = house.mutationChoices.includes(mutationKey) ? mutationKey : house.mutationChoices[0];
        const mutation = NAVIGATOR_MUTATION_BY_KEY[key];
        if (canGainNavigatorMutation(mutation,used)) selected.push({ mutation, roll: null });
      }
    } else {
      const have = flagged.filter(item => item.getFlag("warhammer-dbc", "navigatorMutation.houseKey") === house.key).length;
      while (have + selected.length < (Number(house.randomMutations) || 0)) {
        const entry = await chooseNavigatorMutation(this.actor,used,()=>this._rollWoundsFormula("1d100"),{start:true});
        if (!entry) break;
        used.add(entry.mutation.key);
        selected.push(entry);
      }
    }

    let mutations = 0, traits = 0;
    for (const entry of selected) {
      const result = await this._grantCreationNavigatorMutation(entry.mutation, house, entry.roll, entry.attempts);
      if (result.created) mutations++;
      traits += result.traits || 0;
    }

    let corruption = 0;
    const previousCor = this.actor.getFlag("warhammer-dbc", "navigatorHouseCorruption");
    if (house.corruption && previousCor?.houseKey !== house.key) {
      corruption = await this._rollWoundsFormula(house.corruption);
      await this.actor.update({ "system.corruption.value": (Number(this.actor.system.corruption?.value) || 0) + corruption });
      await this.actor.setFlag("warhammer-dbc", "navigatorHouseCorruption", { houseKey: house.key, value: corruption });
    }
    return { mutations, traits, corruption };
  }
}
