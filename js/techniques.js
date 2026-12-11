/* Techniques ("arts"): cultivation methods a character learns, equips in a limited
   number of slots, and slowly masters. Definitions live in data/techniques.json and the
   numbers (slots, mastery, affinity) in data/balance.json. No DOM access.

   A character has:
     p.tech      = { techId: practiceYears }   every art they know
     p.techEquip = [techId, ...]               arts currently equipped (limited by slots)

   Equipped arts add their "mods" (same keys as equipment) through Game.items.mod(). */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const cfg = () => G.data.balance.techniques;

  const custom = {}; // personal manuals made for one character (kept in p.customArts)
  let cache = null;
  function def(id) {
    if (custom[id]) return custom[id];
    if (!cache || cache.src !== G.data.techniques) {
      cache = { src: G.data.techniques, map: {} };
      (G.data.techniques || []).forEach(t => (cache.map[t.id] = t));
    }
    return cache.map[id] || null;
  }

  const all = () => G.data.techniques || [];
  const registerCustom = p => { Object.keys(p.customArts || {}).forEach(id => { custom[id] = p.customArts[id]; }); };

  // The common manual a sect elder writes for an outer disciple: unique to this character.
  const ADJ = ["Quiet", "Wandering", "Steady", "Patchwork", "Sparrow", "Reed", "Dawn", "Mountain Stream", "Borrowed", "Humble", "Winter", "Firefly"];
  const NOUN = ["Rhyme", "Primer", "Notes", "Verses", "Sketch", "Cadence"];
  function makeCommon(p) {
    const root = G.data.roots[p.root].name, id = "common_" + U.rand(1000, 99999), given = p.name.split(" ").pop();
    const extra = U.pick([["regen", [0.5, 1]], ["luck", [1, 2]], ["intelligence", [1, 2]], ["safety", [0.01, 0.02]], ["meditation", [0.05, 0.1]]]);
    const val = extra[1][0] < 1 && extra[0] !== "regen" ? Math.round((extra[1][0] + U.random() * (extra[1][1] - extra[1][0])) * 100) / 100 : Math.round(extra[1][0] + U.random() * (extra[1][1] - extra[1][0]));
    const mods = { qiMult: Math.round((0.06 + U.random() * 0.05) * 100) / 100 };
    mods[extra[0]] = val;
    const d = { id, name: given + "'s " + U.pick(ADJ) + " " + root + " " + U.pick(NOUN), grade: 1, type: "cultivation", sub: "breathing", personal: true, desc: "A common manual written by the sect's elders for you alone, fitted to your " + root.toLowerCase() + " root and temperament.", mods };
    p.customArts = p.customArts || {}; p.customArts[id] = d; custom[id] = d;
    return d;
  }
  const known = (p, id) => U.hasOwn(p.tech, id);
  const slots = p => cfg().slots[p.realm];
  const equipped = p => p.techEquip.filter(id => known(p, id));
  const hasMethod = p => equipped(p).length > 0 || (G.paths && G.paths.count(p) > 0);

  // Mastery level 1..3 from years practiced.
  function level(p, id) {
    const years = p.tech[id] || 0, steps = cfg().masteryYears;
    let lv = 1;
    for (let i = 1; i < steps.length; i++) if (years >= steps[i]) lv = i + 1;
    return lv;
  }
  const levelName = lv => cfg().levelNames[lv - 1];

  // Multiplier on an art's bonuses: mastery level x element affinity.
  function scale(p, id) {
    const d = def(id);
    let s = cfg().levelMult[level(p, id) - 1];
    if (d.element) s *= G.data.roots[p.root].name === d.element ? cfg().affinity.match : cfg().affinity.mismatch;
    return s;
  }

  // Total bonus for one modifier key from all equipped arts.
  function mod(p, key) {
    let sum = 0;
    for (const id of equipped(p)) {
      const d = def(id);
      if (d && d.mods && d.mods[key]) sum += d.mods[key] * scale(p, id);
    }
    return sum;
  }

  const grade = id => (def(id) || {}).grade || 1;
  const gradeName = id => cfg().grades[grade(id) - 1];
  const typeName = id => cfg().types[(def(id) || {}).type] || "";

  // Some high-grade manuals choose their reader. Returns true when this person is accepted.
  function chosenBy(p, id) {
    const d = def(id);
    if (!d || !d.chosen) return true;
    if (!G.cond.testAll(p, d.chosen.if)) return false;
    return U.random() < d.chosen.chance + G.cond.value(p, "luck") * cfg().chosenLuck;
  }

  // A random art within the given grades (not yet known, and not already tried this call).
  function randomArt(p, spec) {
    const lo = spec.grade ? spec.grade[0] : 1, hi = spec.grade ? spec.grade[1] : 6;
    const pool = all().filter(d => d.grade >= lo && d.grade <= hi && !known(p, d.id) && (!spec.type || d.type === spec.type) && (!d.talent || G.talents.has(p, d.talent)));
    if (!pool.length) return null;
    // an art that suits your talent is much more likely to find you
    const weights = pool.map(d => (d.talent ? 5 : 1));
    let r = U.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) return pool[i].id; }
    return pool[pool.length - 1].id;
  }

  // Learn an art (equips it automatically if a slot is free). Returns false if already known.
  function learn(p, id) {
    if (!def(id) || known(p, id)) return false;
    p.tech[id] = 0; p.everArt = true;
    if (p.techEquip.length < slots(p)) p.techEquip.push(id);
    return true;
  }

  function equip(p, id) {
    if (!known(p, id) || p.techEquip.includes(id) || p.techEquip.length >= slots(p)) return false;
    p.techEquip.push(id);
    return true;
  }

  function unequip(p, id) {
    const i = p.techEquip.indexOf(id);
    if (i < 0) return false;
    p.techEquip.splice(i, 1);
    return true;
  }

  // Every equipped art gains practice. Returns the arts that just reached a new level.
  function practice(p, amount) {
    const ups = [];
    for (const id of equipped(p)) {
      const before = level(p, id);
      p.tech[id] += amount;
      const after = level(p, id);
      if (after > before) ups.push({ id, name: def(id).name, levelName: levelName(after) });
    }
    return ups;
  }

  const price = d => Math.round((d.price || 0) * (G.data.balance.techniques.priceMult || 1));
  G.tech = { registerCustom, makeCommon, hasMethod, price, grade, gradeName, typeName, chosenBy, randomArt, def, all, known, slots, equipped, level, levelName, scale, mod, learn, equip, unequip, practice };
})();
