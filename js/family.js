/* Family: a partner, children, and heirs who carry a bloodline into the next life.
   No DOM access.

   p.partner    { name, bond 0-100, age, lifespan, cultivator } or null
   p.children   [{ name, born (the parent's age), root, talent 1-100 }]
   p.generation 1 for a first life; each heir is one more
*/
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, U = G.util;
  const F = () => D.balance.family;

  const hasPartner = p => !!p.partner;
  const bond = p => (p.partner ? p.partner.bond : 0);

  // A bonded partner helps a little. A cultivator partner also helps your cultivation.
  function mod(p, key) {
    const pt = p.partner;
    if (!pt || pt.bond < F().bondPerk) return 0;
    if (key === "luck") return F().perkLuck;
    if (key === "qiMult" && pt.cultivator) return F().perkQi;
    return 0;
  }

  // A partner's hidden makeup, filled in on first need (also for partners that came from the People list).
  const LOOKS = ["striking", "plain but warm", "sharp-eyed", "gentle", "scarred and handsome", "otherworldly pale", "sun-browned", "elegant"];
  function genes(pt, p) {
    if (pt.root === undefined) {
      const heavenly = D.roots.length - 1;
      pt.root = pt.cultivator ? (U.random() < 0.06 ? heavenly : U.rand(0, heavenly - 1)) : (U.random() < 0.01 ? heavenly : U.rand(0, heavenly - 1));
    }
    if (pt.intelligence === undefined) pt.intelligence = Math.round(30 + U.rand(0, 40) + (pt.cultivator ? 15 + (p ? p.realm * 12 : 0) : 0));
    if (pt.luck === undefined) pt.luck = Math.round(30 + U.rand(0, 40) + (p ? p.realm * 6 : 0));
    if (pt.looksVal === undefined) pt.looksVal = Math.round(30 + U.rand(0, 45) + (pt.cultivator ? 12 + (p ? p.realm * 10 : 0) : 0));
    if (!pt.talents) pt.talents = G.talents && U.chance(pt.cultivator ? 0.6 : 0.3) ? G.talents.roll(null).slice(0, 2) : [];
    if (!pt.look) pt.look = U.pick(LOOKS);
    if (!pt.origin) pt.origin = pt.cultivator ? U.pick(["a wandering cultivator", "a disciple of a small sect", "a fallen noble house", "a hermit's apprentice"]) : U.pick(["a farming village", "a market town", "a merchant house", "a fishing hamlet"]);
    return pt;
  }

  function addPartner(p, kind) {
    const cult = kind === "cultivator", f = F();
    p.partner = {
      name: U.pick(D.flavor.partnerNames), bond: f.startBond, cultivator: cult,
      age: cult ? p.age : p.age + U.rand(-5, 5),
      lifespan: cult ? f.cultivatorLifespan : U.rand(f.mortalLifespanMin, f.mortalLifespanMax)
    };
    genes(p.partner, p);
    return p.partner;
  }

  // Children mix both parents, and nature exaggerates: strong traits get stronger, and now and then
  // a child is born a prodigy (or, rarely, a disappointment).
  function addChild(p) {
    if (p.children.length >= F().maxChildren) return null;
    const heavenly = D.roots.length - 1, pt = p.partner ? genes(p.partner, p) : null;
    const mine = { root: p.root, intelligence: p.stats.intelligence, luck: p.stats.luck, looks: p.stats.looks || 45, talents: p.talents || [] };
    const yours = pt || { root: U.rand(0, heavenly - 1), intelligence: U.rand(30, 70), luck: U.rand(30, 70), looksVal: U.rand(30, 75), talents: [] };
    let root = U.pick([mine.root, yours.root]);
    if (U.chance(0.04 + (mine.root === heavenly || yours.root === heavenly ? 0.08 : 0))) root = heavenly;
    else if (U.chance(0.15)) root = U.rand(0, heavenly - 1);
    const notes = [];
    const blend = (a, b) => {
      let v = (a + b) / 2, hi = Math.max(a, b);
      v = v + (hi - v) * 0.6 + U.rand(-8, 14);          // leans toward the stronger parent
      if (hi >= 80) v += U.rand(4, 14);                 // exaggerated when a parent is exceptional
      return v;
    };
    let intelligence = blend(mine.intelligence, yours.intelligence), luck = blend(mine.luck, yours.luck), looks = blend(mine.looks, yours.looksVal || 45);
    let talent = U.rand(20, 55) + Math.round((Math.min(180, intelligence) - 50) * 0.25) + (root === heavenly ? 20 : 0);
    const roll = U.random();
    if (roll < 0.07) { intelligence += 25; luck += 18; looks += 22; talent += 25; notes.push("a prodigy"); }
    else if (roll > 0.96) { intelligence -= 12; looks -= 8; talent -= 12; notes.push("slow to learn"); }
    const tal = [];
    mine.talents.concat(yours.talents).forEach(id => { if (!tal.includes(id) && U.chance(0.45) && tal.length < 3) tal.push(id); });
    if (tal.length) notes.push("born with " + tal.length + " inherited talent" + (tal.length > 1 ? "s" : ""));
    const cap = G.stats ? G.stats.cap(p) : 949;
    const child = {
      name: U.pick(D.flavor.childNames), born: p.age, root,
      talent: U.clamp(Math.round(talent), 1, 100), bond: 50,
      gifts: {
        intelligence: U.clamp(Math.round(intelligence), 5, cap),
        luck: U.clamp(Math.round(luck), 5, cap),
        looks: U.clamp(Math.round(looks), 5, cap)
      },
      talents: tal, note: notes.join(", ")
    };
    p.children.push(child);
    return child;
  }

  // The eldest child with room to grow benefits from training.
  function trainChild(p, n) {
    const c = p.children.slice().sort((a, b) => a.talent - b.talent)[0];
    if (!c) return null;
    c.talent = U.clamp(c.talent + n, 1, 100);
    return c;
  }

  // Once a year: a mortal partner grows old. Returns a message when they die.
  function yearly(p) {
    const pt = p.partner;
    if (!pt) return null;
    pt.age++;
    if (pt.age >= pt.lifespan) {
      p.partner = null;
      p.flags.widowed = p.age;
      p.stats.luck = G.stats.clampStat(p, "luck", p.stats.luck - (pt.bond >= 60 ? 3 : 1));
      return pt.name + " has passed away after " + (pt.cultivator ? "a long road together" : "a full life") + ".";
    }
    return null;
  }

  // Everything an heir could inherit from this life.
  function legacy(p) {
    // A parent who retires on their own hands down their finest piece of equipment too.
    let item = null, price = -1;
    if (p.retired) I_equipped(p).forEach(d => { const v = (d.price || 0) + (d.mods ? Object.values(d.mods).reduce((a, b) => a + Math.abs(b), 0) * 100 : 0); if (v > price) { price = v; item = d.id; } });
    const bestMethod = G.paths.held(p).filter(e => (G.paths.def(e.id) || {}).kind === "method").sort((a, b) => G.paths.def(b.id).grade - G.paths.def(a.id).grade || b.tier - a.tier)[0];
    const bestPath = G.paths.held(p).filter(e => (G.paths.def(e.id) || {}).kind !== "method" && (G.paths.def(e.id) || {}).kind !== "common").slice().sort((a, b) => b.tier - a.tier || b.years - a.years)[0];
    return {
      path: bestPath ? bestPath.origin : null, method: bestMethod ? bestMethod.id : null,
      parent: p.name, generation: p.generation || 1, gold: p.gold, item, age: p.age,
      partner: p.partner ? { name: p.partner.name, age: p.partner.age, lifespan: p.partner.lifespan, cultivator: !!p.partner.cultivator, gender: p.partner.gender } : null,
      children: p.children.map(c => c.name), talents: (p.talents || []).slice()
    };
  }

  const I_equipped = p => G.items.equippedIds(p).map(G.items.def).filter(Boolean);

  function heirs(p) {
    return p.children.map((c, i) => ({ index: i, name: c.name, root: c.root, talent: c.talent, rootName: D.roots[c.root].name }));
  }

  G.family = { genes, hasPartner, bond, mod, addPartner, addChild, trainChild, yearly, legacy, heirs };
})();
