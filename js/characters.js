/* Static characters foundation (data/characters.json).
   Fixed, hand-authored characters across Sects, Cults, Imperial Court, Hegemony,
   Academy, and special Events whose identity, stats, rank, manuals, and lore stay
   consistent across every life/run. No DOM access. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, U = G.util;
  const CD = () => (D.characters || { categories: [], characters: [] });

  const all = () => CD().characters || [];
  const def = id => all().find(c => c.id === id) || null;
  const byCategory = cat => all().filter(c => c.category === cat);
  const byFaction = faction => all().filter(c => c.faction === faction);
  const forSect = sectName => all().filter(c => (c.sect || c.faction) === sectName && (c.category === "sect" || c.category === "cult" || !!c.sect));

  function ensure(p) {
    if (!p) return;
    if (!p.staticNpcs || typeof p.staticNpcs !== "object") p.staticNpcs = {};
  }

  function toStats(c) {
    const r = c.realm || 0;
    const base = 38 + r * 58;
    const ov = c.stats || {};
    const v = (k, fallback) => Math.round(typeof ov[k] === "number" ? ov[k] : fallback);
    const body = v("body", base + 12);
    const steel = v("steel", base + 14);
    const proficiency = v("proficiency", base + 15);
    return {
      body,
      mind: v("mind", base + 12),
      intelligence: v("intelligence", base + 18),
      charisma: v("charisma", 40 + r * 35),
      social: v("social", 38 + r * 30),
      looks: v("looks", 55 + Math.min(40, r * 4)),
      luck: v("luck", 45 + r * 12),
      steel,
      river: v("river", 40 + r * 28),
      proficiency,
      influence: v("influence", 30 + r * 45),
      ruthlessness: v("ruthlessness", c.category === "cult" ? 70 + r * 25 : 35 + r * 10),
      detachment: v("detachment", 25 + r * 18),
      karma: v("karma", c.category === "cult" ? 20 : 60),
      power: v("power", (body + steel + proficiency) / 3 + r * 38)
    };
  }

  function formatRank(c) {
    if (!c) return "Mortal";
    const r = c.realm || 0;
    if (!c.cultivator && r <= 0) return "Mortal";
    const rDef = D.realms && D.realms[r];
    const name = rDef ? rDef.name : "Realm " + r;
    return name + (c.substage ? " (" + c.substage + ")" : "");
  }

  // Spawns a static character into p.people cleanly without duplicating them in this life.
  function spawn(p, id, overrides) {
    ensure(p);
    const c = def(id);
    if (!c) return null;
    if (!Array.isArray(p.people)) p.people = [];
    const existing = p.people.find(n => n.staticId === id);
    if (existing) return existing;

    overrides = overrides || {};
    const cult = c.cultivator !== undefined ? !!c.cultivator : ((c.realm || 0) > 0 || (c.methods && c.methods.length > 0));
    const st = toStats(c);
    const memState = p.staticNpcs[id] || {};
    const npc = {
      id: "n" + (p.nextNpc = (p.nextNpc || 1) + 1),
      staticId: id,
      immutable: c.immutable !== false,
      rel: overrides.rel || c.rel || (c.category === "sect" || c.category === "cult" ? "member" : "mentor"),
      gender: c.gender || "other",
      name: c.name,
      title: c.title || (Array.isArray(c.titles) && c.titles[0]) || "",
      titles: Array.isArray(c.titles) ? c.titles.slice() : [],
      category: c.category || "world",
      faction: c.faction || "",
      sect: c.sect || "",
      age: typeof c.age === "number" ? c.age : 30 + (c.realm || 0) * 18,
      lifespan: typeof c.lifespan === "number" ? c.lifespan : cult ? 130 + (c.realm || 0) * 40 : 80,
      bond: overrides.bond !== undefined ? overrides.bond : (typeof memState.bond === "number" ? memState.bond : (typeof c.bond === "number" ? c.bond : 30)),
      cultivator: cult,
      realm: U.clamp(c.realm || 0, 0, D.realms.length - 1),
      substage: c.substage || (cult ? "Peak" : ""),
      methods: Array.isArray(c.methods) ? c.methods.slice() : [],
      talents: Array.isArray(c.talents) ? c.talents.slice() : [],
      trait: c.trait || "stern",
      status: Array.isArray(c.status) ? c.status.slice() : ["Notable"],
      stats: st,
      bio: c.bio || "",
      level: 0,
      flags: Object.assign({}, c.flags || {}, { static: true }),
      seen: p.age || 0
    };
    if (typeof c.sectRank === "number") npc.rank = c.sectRank;
    if (npc.age >= npc.lifespan) npc.lifespan = npc.age + 25;
    p.people.push(npc);
    p.staticNpcs[id] = { met: !!memState.met, alive: true, bond: npc.bond };
    return npc;
  }

  function meet(p, id, overrides) {
    const n = spawn(p, id, overrides);
    if (!n) return null;
    p.staticNpcs[id] = Object.assign(p.staticNpcs[id] || {}, { met: true, alive: true, bond: n.bond });
    p.withNpc = n.id;
    return n;
  }

  function listKnown(p) {
    ensure(p);
    return all().filter(c => c.public || (p.staticNpcs[c.id] && p.staticNpcs[c.id].met) || (p.people || []).some(n => n.staticId === c.id)).map(c => {
      const live = (p.people || []).find(n => n.staticId === c.id);
      return live || Object.assign({ stats: toStats(c), status: c.status || ["Notable"], cultivator: (c.realm || 0) > 0, staticId: c.id }, c);
    });
  }

  G.characters = {
    all, def, byCategory, byFaction, forSect,
    ensure, toStats, formatRank, spawn, meet, listKnown
  };
})();
