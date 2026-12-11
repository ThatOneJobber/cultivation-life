/* Talents: inborn affinities for particular ways of cultivating (data/talents.json). No DOM access.
   p.talents is a list of ids. Talents give passive modifiers, unlock arts marked with the same
   "talent" field, and can be tested in conditions with "talent:id". */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, U = G.util;
  const all = () => D.talents.talents;
  const def = id => all().find(t => t.id === id) || null;
  const has = (p, id) => !!(p.talents && p.talents.includes(id));
  const RARITY = { common: "Common", rare: "Rare", epic: "Epic", legendary: "Legendary" };

  function pickNew(have) {
    const pool = all().filter(t => !have.includes(t.id));
    let r = U.random() * pool.reduce((s, t) => s + t.weight, 0);
    for (const t of pool) { r -= t.weight; if (r <= 0) return t; }
    return pool[pool.length - 1];
  }

  // Talents for a new life. An heir may inherit from the parent.
  function roll(heir) {
    const c = D.talents.config, out = [];
    if (heir && heir.legacy && heir.legacy.talents) heir.legacy.talents.forEach(id => { if (U.random() < c.heirInherit && def(id)) out.push(id); });
    if (heir && heir.child && heir.child.talents) heir.child.talents.forEach(id => { if (!out.includes(id) && def(id)) out.push(id); });
    let r = U.random(), n = 0;
    for (let i = 0; i < c.count.length; i++) { r -= c.count[i]; if (r <= 0) { n = i; break; } n = i; }
    for (let i = 0; i < n && out.length < 3; i++) out.push(pickNew(out).id);
    return out;
  }

  function mod(p, key) {
    let s = 0;
    (p.talents || []).forEach(id => { const t = def(id); if (t && t.mods[key]) s += t.mods[key]; });
    return s;
  }

  // 0 (none) to 3: how remarkable the character's talents are. Used by recruiters.
  function score(p) {
    let s = 0;
    (p.talents || []).forEach(id => { const t = def(id); s += { common: 0.5, rare: 1, epic: 2, legendary: 3 }[t.rarity]; });
    return s;
  }
  const best = p => (p.talents || []).map(def).filter(Boolean).sort((a, b) => ["common", "rare", "epic", "legendary"].indexOf(b.rarity) - ["common", "rare", "epic", "legendary"].indexOf(a.rarity))[0] || null;

  G.talents = { all, def, has, roll, mod, score, best, RARITY };
})();
