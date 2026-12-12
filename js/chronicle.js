/* The yearly chronicle (data/chronicle.json): one small line of world, sect or personal news each year.
   A slowly changing world state (ruler, mood, harvest, prices) makes the lines connect from year to year,
   and lines about people name the real ones in your life. No DOM access. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const D = () => G.data.chronicle;

  function ensure(p) {
    const w = D().world;
    if (!p.world) p.world = { ruler: U.pick(w.rulers), place: U.pick(w.places), mood: U.pick(w.moods), harvest: "fair", prices: "steady" };
    if (!p.chronicleSeen) p.chronicleSeen = [];
    return p.world;
  }

  // The world drifts: wars end, harvests fail, prices follow.
  function advance(p) {
    const w = ensure(p), c = D().config.worldChange, pool = D().world;
    if (U.chance(c.mood)) w.mood = U.pick(pool.moods);
    if (U.chance(c.harvest)) w.harvest = U.pick(pool.harvests);
    if (U.chance(c.prices) || w.harvest === "lean" && w.prices !== "high" && U.chance(0.6)) w.prices = w.harvest === "lean" ? "high" : w.harvest === "bountiful" ? "low" : U.pick(pool.prices);
    if (U.chance(0.03)) w.ruler = U.pick(pool.rulers);
  }

  function npcFor(p, rel) { const l = G.people.list(p).filter(n => n.rel === rel); return l.length ? U.pick(l) : null; }

  function fits(p, t) {
    const w = ensure(p), c = t.when || {};
    if (t.minAge !== undefined && p.age < t.minAge) return false;
    if (t.maxAge !== undefined && p.age > t.maxAge) return false;
    if (t.minRealm !== undefined && p.realm < t.minRealm) return false;
    if (t.maxRealm !== undefined && p.realm > t.maxRealm) return false;
    if (c.mood && w.mood !== c.mood) return false;
    if (c.harvest && w.harvest !== c.harvest) return false;
    if (c.prices && w.prices !== c.prices) return false;
    if (c.sect !== undefined && !!p.sect !== c.sect) return false;
    if (c.rel && !npcFor(p, c.rel)) return false;
    return true;
  }

  function fill(p, t) {
    const w = ensure(p), pools = D().pools;
    let npc = null;
    if (t.when && t.when.rel) npc = npcFor(p, t.when.rel);
    const others = G.sects.names().filter(n => n !== p.sect);
    return t.text
      .replace(/\{pool:(\w+)\}/g, (m, k) => (pools[k] ? U.pick(pools[k]) : k))
      .replace(/\{ruler\}/g, w.ruler).replace(/\{place\}/g, w.place)
      .replace(/\{sect\}/g, p.sect || "a distant sect").replace(/\{othersect\}/g, U.pick(others))
      .replace(/\{npc\}/g, npc ? npc.name : "someone");
  }

  // Add this year's line to the log. Never repeats a line within the last few decades.
  function yearly(p) {
    if (p.age < 2) return;
    advance(p);
    const recent = p.chronicleSeen, weight = { relations: 2.2, sect: 2, world: 1.2, market: 0.8, life: 0.7 };
    const cands = D().templates.filter(t => !recent.includes(t.id) && fits(p, t));
    if (!cands.length) { p.chronicleSeen = []; return; }
    let r = U.random() * cands.reduce((s, t) => s + (weight[t.cat] || 1), 0), pick = cands[0];
    for (const t of cands) { r -= weight[t.cat] || 1; if (r <= 0) { pick = t; break; } }
    recent.push(pick.id);
    while (recent.length > D().config.recent) recent.shift();
    G.state.addLog(fill(p, pick), "dim");
  }

  G.chronicle = { ensure, advance, yearly };
})();
