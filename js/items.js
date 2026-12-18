/* Inventory helpers: owning, equipping and the bonuses equipment gives.
   Item definitions live in data/items.json. No DOM access.

   A character has:
     p.inv   = { itemId: count }            everything owned
     p.equip = { weapon, armor, helm, boots, talisman, ring }
     p.refine = { itemId: level }   how far each piece has been refined  itemId currently worn in each slot
*/
(function () {
  const G = (globalThis.Game = globalThis.Game || {});

  const SLOTS = ["weapon", "armor", "helm", "boots", "talisman", "ring"];
  // Bonuses equipment can give (the "mods" of an item):
  //   power       added to fight chances        guard      fraction of damage ignored (max 0.6)
  //   regen       extra health healed per year  qiMult     extra fraction of qi gained
  //   breakBonus  added to breakthrough chance  luck, intelligence   added to those stats
  //   meditation  extra fraction of qi from meditating   safety  lower chance of meditation deviation
  //   vitality    slows the health decline of old age (fraction)
  // Equipment and equipped techniques both use these keys.
  const MOD_KEYS = ["power", "guard", "regen", "qiMult", "breakBonus", "luck", "intelligence", "meditation", "safety", "vitality", "looks", "body", "mind", "charisma", "social", "river", "steel", "ruthlessness", "influence", "proficiency"];
  const CAPS = { guard: 0.6, vitality: 0.8, safety: 0.1 };

  let cache = null;
  function def(id) {
    if (!cache || cache.src !== G.data.items) {
      cache = { src: G.data.items, map: {} };
      (G.data.items || []).forEach(i => (cache.map[i.id] = i));
    }
    return cache.map[id] || null;
  }

  const count = (p, id) => (p.inv && p.inv[id]) || 0;
  const total = p => Object.keys(p.inv).reduce((s, k) => s + p.inv[k], 0);

  // Change the amount of an item (never below 0). Returns the actual change.
  function add(p, id, n) {
    const before = count(p, id);
    const after = Math.max(0, before + n);
    if (after) p.inv[id] = after; else delete p.inv[id];
    if (!after) SLOTS.forEach(s => { if (p.equip[s] === id) p.equip[s] = null; });
    return after - before;
  }

  const EQ = () => G.data.balance.equipment;
  const refineLevel = (p, id) => (p.refine && p.refine[id]) || 0;
  const refineMult = (p, id) => 1 + EQ().refine.bonus * refineLevel(p, id);
  const refineCost = (p, id) => Math.round(EQ().refine.costBase * Game.util.pow(refineLevel(p, id) + 1, EQ().refine.costPow) * (1 + (def(id).price || 0) / 600));
  const buyPrice = (p, d) => { const pr = d && d.price; return pr > 0 && G.lifestyles ? G.lifestyles.buyPrice(p, pr) : pr; };
  const sellPrice = (p, d) => {
    const base = Math.floor(((d && d.price) || 20) * EQ().refine.sellShare * (1 + 0.5 * refineLevel(p, d.id)));
    return G.lifestyles ? G.lifestyles.sellPrice(p, base) : base;
  };
  const refineChance = (p, id) => Math.max(0.2, Math.min(0.98, 1 - EQ().refine.failBase - EQ().refine.failPerLevel * refineLevel(p, id) + (G.lifestyles ? G.lifestyles.refineBonus(p) : 0)));

  // Set bonuses from worn pieces: { sets: [{ id, name, n, total, bonus }], mods }
  function setBonus(p) {
    const cfg = EQ().sets || {}, out = { sets: [], mods: {} }, worn = {};
    equippedIds(p).forEach(id => { const d = def(id); if (d && d.set) worn[d.set] = (worn[d.set] || 0) + 1; });
    Object.keys(worn).forEach(sid => {
      const c = cfg[sid], n = worn[sid];
      const total = (G.data.items || []).filter(x => x.set === sid).length;
      const bonus = n >= 3 ? c.three : n >= 2 ? c.two : null;
      out.sets.push({ id: sid, name: c.name, n, total, bonus });
      if (bonus) Object.keys(bonus).forEach(k => { out.mods[k] = (out.mods[k] || 0) + bonus[k]; });
    });
    return out;
  }
  // A rough single number for "which piece is better", used for comparisons and Equip best.
  const W = { power: 1, guard: 60, regen: 2, qiMult: 100, breakBonus: 150, luck: 1.5, intelligence: 1.5, meditation: 80, safety: 150, vitality: 60, looks: 1.2, body: 1.4, mind: 1.4, charisma: 1.2, social: 1.1, river: 1.2, steel: 1.2, ruthlessness: 0.8, influence: 1.2, proficiency: 1.5 };
  const rating = (p, id) => { const d = def(id); return d && d.mods ? Object.keys(d.mods).reduce((s, k) => s + d.mods[k] * (W[k] || 1) * refineMult(p, id), 0) : 0; };
  function bestFor(p, slot) {
    let best = null, v = -1;
    Object.keys(p.inv).forEach(id => { const d = def(id); if (d && d.type === "equipment" && d.slot === slot && rating(p, id) > v) { v = rating(p, id); best = id; } });
    return best;
  }

  const equippedIds = p => SLOTS.map(s => p.equip[s]).filter(id => id && count(p, id) > 0);

  // Total bonus for a key from worn equipment, equipped techniques AND sect rank.
  function mod(p, key) {
    let sum = (G.sects ? G.sects.mod(p, key) : 0) + (G.family ? G.family.mod(p, key) : 0) + (G.people ? G.people.mod(p, key) : 0) + (G.talents ? G.talents.mod(p, key) : 0) + (G.paths ? G.paths.mod(p, key) : 0) + (G.status ? G.status.mod(p, key) : 0) + (G.school ? G.school.mod(p, key) : 0) + (G.karma ? G.karma.mod(p, key) : 0) + (G.lifestyles ? G.lifestyles.mod(p, key) : 0);
    for (const id of equippedIds(p)) {
      const d = def(id);
      if (d && d.mods && d.mods[key]) sum += d.mods[key] * refineMult(p, id);
    }
    const sb = setBonus(p);
    if (sb.mods[key]) sum += sb.mods[key];
    if (p.bodyRestored) {
      const RESTORE_MODS = { power: 45, guard: 0.15, vitality: 0.25, regen: 4, qiMult: 0.25 };
      if (RESTORE_MODS[key]) sum += RESTORE_MODS[key];
    }
    if (G.paths && G.paths.has(p, "imperial_hegemony") && !G.paths.isPowerSuppressed(p) && !(p.battle && p.battle.me && p.battle.me.fx && p.battle.me.fx.prohibit)) {
      if (key === "power") sum = Math.round(sum * 1.2);
      else if (key === "qiMult") sum = Math.round((sum + 0.2) * 1000) / 1000;
    }
    return CAPS[key] !== undefined ? Math.min(sum, CAPS[key]) : sum;
  }

  // Human-readable bonuses, e.g. "+9 power, +12% qi".
  const r1 = n => Math.round(n * 10) / 10;
  const pct = n => Math.round(n * 100) + "%";
  const FMT = {
    power: n => "+" + Math.round(n) + " power",
    guard: n => pct(n) + " less damage",
    regen: n => "+" + r1(n) + " health a year",
    qiMult: n => "+" + pct(n) + " qi",
    breakBonus: n => "+" + pct(n) + " breakthrough chance",
    luck: n => "+" + Math.round(n) + " luck",
    intelligence: n => "+" + Math.round(n) + " intelligence",
    meditation: n => "+" + pct(n) + " qi from meditating",
    safety: n => pct(n) + " lower meditation risk",
    vitality: n => pct(n) + " slower old-age decline",
    looks: n => "+" + Math.round(n) + " looks",
    body: n => "+" + Math.round(n) + " body endurance",
    mind: n => "+" + Math.round(n) + " mind endurance",
    charisma: n => "+" + Math.round(n) + " charisma",
    social: n => "+" + Math.round(n) + " social",
    river: n => "+" + Math.round(n) + " river",
    steel: n => "+" + Math.round(n) + " steel",
    ruthlessness: n => "+" + Math.round(n) + " ruthlessness",
    influence: n => "+" + Math.round(n) + " influence",
    proficiency: n => "+" + Math.round(n) + " proficiency"
  };
  // Negative values (the price of some bonuses) read as penalties.
  const NEG = {
    power: n => "-" + Math.round(n) + " power",
    guard: n => pct(n) + " more damage taken",
    regen: n => "-" + r1(n) + " health a year",
    qiMult: n => "-" + pct(n) + " qi",
    breakBonus: n => "-" + pct(n) + " breakthrough chance",
    luck: n => "-" + Math.round(n) + " luck",
    intelligence: n => "-" + Math.round(n) + " intelligence",
    meditation: n => "-" + pct(n) + " qi from meditating",
    safety: n => pct(n) + " higher meditation risk",
    vitality: n => pct(n) + " faster old-age decline",
    looks: n => "-" + Math.round(n) + " looks",
    body: n => "-" + Math.round(n) + " body endurance",
    mind: n => "-" + Math.round(n) + " mind endurance",
    charisma: n => "-" + Math.round(n) + " charisma",
    social: n => "-" + Math.round(n) + " social",
    river: n => "-" + Math.round(n) + " river",
    steel: n => "-" + Math.round(n) + " steel",
    ruthlessness: n => "-" + Math.round(n) + " ruthlessness",
    influence: n => "-" + Math.round(n) + " influence",
    proficiency: n => "-" + Math.round(n) + " proficiency"
  };
  const modText = (mods, scale) => Object.keys(mods).map(k => { const v = mods[k] * (scale || 1); return v < 0 ? NEG[k](-v) : FMT[k](v); }).join(", ");

  G.items = { refineLevel, refineMult, refineCost, refineChance, buyPrice, sellPrice, setBonus, rating, bestFor, SLOTS, MOD_KEYS, def, count, total, add, mod, modText, equippedIds, all: () => G.data.items || [] };
})();
