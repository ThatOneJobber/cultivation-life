/* People: the family, friends, rivals, mentors and pets who share your life. No DOM access.

   p.people     [{ id, rel, name, gender, age, lifespan, bond 0-100, cultivator, realm, methods[], trait,
                   level, species, flags, seen }]  everyone except the partner and children
   p.nextNpc    counter for ids
   p.social     social actions used this year (limit: data/people.json config.actionsPerYear)
   p.withNpc    id of the person an event, action or battle is currently about

   Your partner (p.partner) and children (p.children) keep their own records (see family.js);
   this module shows them through the same interface, with ids "partner" and "child:0", "child:1"...
   Everything data-driven (actions, names, pets) lives in data/people.json. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, U = G.util;
  const P = () => D.people;
  const cfg = () => P().config;

  const PRON = { male: ["he", "him", "his"], female: ["she", "her", "her"], it: ["it", "it", "its"], other: ["they", "them", "their"] };

  function genStats(realm, rel, o) {
    o = o || {};
    const r = realm || 0, base = 36 + r * 58;
    const isMentor = rel === "mentor", isRival = rel === "rival", isMember = rel === "member";
    const body = Math.round(base + U.rand(4, 38) + (isRival ? 8 : 0));
    const mind = Math.round(base + U.rand(4, 38) + (isMentor ? 16 : 0));
    const intelligence = Math.round(base + U.rand(6, 42) + (isMentor ? 18 : 0));
    const steel = Math.round(base + U.rand(4, 38) + (isRival || isMember ? 8 : 0));
    const proficiency = Math.round(base + U.rand(4, 40) + (isMentor ? 15 : 0));
    const power = Math.round((body + steel + proficiency) / 3 + r * 38);
    return {
      body, mind, intelligence,
      charisma: Math.round(32 + r * 30 + U.rand(0, 42)),
      social: Math.round(30 + r * 25 + U.rand(0, 42)),
      looks: Math.round(typeof o.looks === "number" ? o.looks : U.rand(28, 92)),
      luck: Math.round(U.rand(25, 78) + r * 8),
      steel,
      river: Math.round(28 + r * 26 + U.rand(0, 40)),
      proficiency,
      influence: Math.round(18 + r * 38 + U.rand(0, 35) + (isMember && o.rank ? o.rank * 18 : 0)),
      ruthlessness: Math.round(rel === "rival" ? U.rand(48, 86) : U.rand(20, 62)),
      detachment: Math.round(isMentor ? U.rand(40, 82) : U.rand(15, 55)),
      karma: Math.round(U.rand(30, 75)),
      power
    };
  }

  function statusFor(n, p) {
    if (!n) return [];
    if (Array.isArray(n.status) && n.immutable) return n.status.slice();
    const out = [];
    if (n.rel === "pet") { out.push("Companion", "Level " + (n.level || 0)); return out; }
    out.push(n.cultivator ? "Cultivator" : "Mortal");
    if (n.staticId) out.push("Static");
    if (n.rel === "member" && p && p.sect) out.push(p.sect);
    if (n.flags && n.flags.backer) out.push("Sect Backer");
    if (n.flags && n.flags.crush) out.push("Sweetheart");
    if (n.rel === "partner") out.push("Dao Partner");
    if (n.rel === "rival") out.push("Rival");
    if (n.rel === "mentor") out.push("Mentor");
    if (n.age >= 60 && !n.cultivator) out.push("Aging");
    return out;
  }

  function ensureNpcStats(n, p) {
    if (!n) return;
    if (n.cultivator && !n.substage) n.substage = U.pick(["Early", "Middle", "Late", "Peak"]);
    if (!n.stats || typeof n.stats !== "object") n.stats = genStats(n.realm || 0, n.rel, n);
    if (!n.faction && n.rel === "member" && p && p.sect) n.faction = p.sect;
    n.status = statusFor(n, p);
  }

  function ensure(p) {
    if (!Array.isArray(p.people)) p.people = [];
    if (!(p.nextNpc >= 1)) p.nextNpc = 1;
    if (!(p.social >= 0)) p.social = 0;
    p.people.forEach(n => ensureNpcStats(n, p));
    p.children.forEach(c => { if (typeof c.bond !== "number") c.bond = 50; });
  }

  const fullName = g => { const n = P().names; return U.pick(n.family) + " " + U.pick(g === "female" ? n.female : n.male); };
  const mortalLife = () => U.rand(60, 82);
  const cultLife = realm => U.rand(100, 130) + realm * 35;

  // A cultivator NPC follows a couple of methods fit for their realm.
  const randomArts = realm => G.paths.npcMethods(realm);

  /* ---------- creating people ---------- */
  // o: gender, name, age, bond, cultivator, realm, methods, species
  function make(p, rel, o) {
    o = o || {};
    ensure(p);
    const pet = rel === "pet";
    const sp = pet ? (P().pets.find(x => x.id === o.species) || U.pick(P().pets)) : null;
    const g = pet ? "it" : o.gender || (rel === "father" ? "male" : rel === "mother" ? "female" : U.chance(0.5) ? "male" : "female");
    const cult = !pet && !!o.cultivator;
    const realm = cult ? (o.realm === undefined ? 0 : U.clamp(o.realm, 0, D.realms.length - 1)) : 0;
    const npc = {
      id: "n" + p.nextNpc++, rel, gender: g,
      name: o.name || (pet ? U.pick(sp.names) : fullName(g)),
      title: o.title || "",
      age: o.age !== undefined ? o.age : pet ? U.rand(0, 2) : p.age + U.rand(-4, 6),
      lifespan: pet ? U.rand(sp.lifespan[0], sp.lifespan[1]) : cult ? cultLife(realm) : mortalLife(),
      bond: o.bond !== undefined ? o.bond : pet ? U.rand(30, 45) : rel === "rival" ? U.rand(10, 25) : U.rand(30, 50),
      cultivator: cult, realm, substage: cult ? (o.substage || U.pick(["Early", "Middle", "Late", "Peak"])) : "",
      methods: cult ? (o.methods || randomArts(realm)) : [],
      stats: o.stats ? Object.assign({}, o.stats) : genStats(realm, rel, o),
      trait: o.trait || U.pick(P().traits), level: 0, flags: {}, seen: p.age
    };
    if (pet) { npc.species = sp.id; npc.level = 0; }
    if (npc.age >= npc.lifespan) npc.lifespan = npc.age + 10;
    npc.status = statusFor(npc, p);
    p.people.push(npc);
    return npc;
  }

  // The "meet" effect: someone new enters your life. rel is friend, rival, mentor or pet.
  function meet(p, spec) {
    const rel = spec.rel;
    if (p.people.filter(n => n.rel === rel).length >= (cfg().maxPerRel[rel] || 8)) return null;
    const cult = spec.cultivator !== undefined ? spec.cultivator : p.realm >= 1 ? true : U.chance(0.15);
    const base = spec.realm === "same" || spec.realm === undefined ? p.realm : p.realm + spec.realm;
    const realm = cult ? Math.max(rel === "mentor" ? 1 : 0, base) : 0;
    const age = rel === "mentor" ? Math.max(p.age + 20, U.rand(40, 90)) : p.age + U.rand(-5, 8);
    const npc = make(p, rel, { cultivator: cult, realm, species: spec.species, age: rel === "pet" ? undefined : Math.max(2, age), bond: spec.bond });
    p.withNpc = npc.id;
    return npc;
  }

  /* ---------- the tournament cast ---------- */
  // Rivals and friends who turn up at the tournament: made once, kept as people in your life.
  const CAST = {
    rich:   { rel: "rival", bond: [5, 15], realm: 0, label: "the rich kid" },
    bully:  { rel: "rival", bond: [5, 15], realm: 0, label: "the bully" },
    genius: { rel: "rival", bond: [10, 25], realm: 1, label: "the prodigy" },
    friend: { rel: "friend", bond: [40, 55], realm: 0, label: "your friend" },
    crush:  { rel: "friend", bond: [38, 50], realm: 0, label: "a fellow contender" }
  };
  function makeCast(p) {
    ensure(p);
    const out = {};
    Object.keys(CAST).forEach(role => {
      const c = CAST[role];
      const n = make(p, c.rel, { cultivator: true, realm: c.realm, age: Math.max(16, p.age + U.rand(-1, 2)), bond: U.rand(c.bond[0], c.bond[1]) });
      n.flags.cast = role;
      out[role] = n.id;
    });
    p.cast = out;
    return out;
  }
  const castNpc = (p, role) => (p.cast && p.cast[role] ? get(p, p.cast[role]) : null);
  function castBond(p, deltas) {
    Object.keys(deltas || {}).forEach(role => { const n = castNpc(p, role); if (n) n.bond = U.clamp(n.bond + deltas[role], 0, 100); });
  }

  // Family you are born into. `bg` is the background chosen for this life.
  function birthFamily(p, clan, art) {
    ensure(p);
    const bond = () => U.rand(cfg().parentBond[0], cfg().parentBond[1]);
    ["father", "mother"].forEach(rel => {
      const cult = clan && (rel === "father" ? U.chance(0.6) : U.chance(0.5));
      make(p, rel, { cultivator: cult, realm: cult ? 1 : 0, age: p.age + U.rand(19, 34), bond: bond(), methods: cult ? (art ? [art] : undefined) : undefined });
    });
    const w = cfg().siblingWeights;
    let r = U.random() * w.reduce((a, b) => a + b, 0), n = 0;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) { n = i; break; } }
    for (let i = 0; i < n; i++) make(p, "sibling", { age: Math.max(0, p.age + U.rand(-6, 8)), bond: U.rand(35, 60) });
  }

  // An heir's family: the surviving parent (if any) and the brothers and sisters.
  function heirFamily(p, heir) {
    ensure(p);
    const lg = heir.legacy;
    if (lg.partner) {
      const age = lg.partner.age - (lg.age - heir.child.born);
      if (age < lg.partner.lifespan - 3 && age >= 16) make(p, lg.partner.gender === "male" ? "father" : "mother", { name: lg.partner.name, gender: lg.partner.gender === "male" ? "male" : "female", age, bond: 60, cultivator: lg.partner.cultivator, realm: lg.partner.cultivator ? 1 : 0 });
    }
    (lg.children || []).forEach(n => { if (n !== heir.child.name) make(p, "sibling", { name: n + " " + (lg.parent.split(" ")[0] || ""), bond: 50, age: Math.max(0, p.age + U.rand(-4, 6)) }); });
  }

  /* ---------- reading people ---------- */
  function virtuals(p) {
    const out = [];
    if (p.partner) {
      const pt = p.partner;
      const pr = pt.cultivator ? Math.max(1, p.realm) : 0;
      if (!pt.stats) pt.stats = genStats(pr, "partner", pt);
      out.push({ id: "partner", rel: "partner", name: pt.name, gender: pt.gender || "other", age: pt.age, lifespan: pt.lifespan, bond: pt.bond, cultivator: !!pt.cultivator, realm: pt.cultivator ? p.realm : 0, substage: pt.cultivator ? "Middle" : "", methods: pt.methods || [], stats: pt.stats, trait: pt.trait, status: pt.cultivator ? ["Dao Partner", "Cultivator"] : ["Partner", "Mortal"], level: 0, flags: pt.flags || {}, virtual: true, pt });
    }
    p.children.forEach((c, i) => {
      if (!c.stats) c.stats = { body: 35, mind: 35, intelligence: c.gifts ? c.gifts.intelligence : 45, charisma: 45, social: 45, looks: c.gifts && c.gifts.looks !== undefined ? c.gifts.looks : 50, luck: c.gifts ? c.gifts.luck : 45, steel: 35, river: 35, proficiency: 30, influence: 15, ruthlessness: 20, detachment: 20, karma: 55, power: 35 };
      out.push({ id: "child:" + i, rel: "child", name: c.name, gender: c.gender || "other", age: p.age - c.born, lifespan: 80, bond: c.bond, cultivator: false, realm: 0, substage: "", methods: [], stats: c.stats, trait: c.trait, status: ["Heir", "Child"], level: 0, talent: c.talent, flags: c.flags || {}, virtual: true, child: c });
    });
    return out;
  }
  const list = p => (p.people || []).concat(virtuals(p));
  const get = (p, id) => list(p).find(n => n.id === id) || null;
  const cur = p => (p.withNpc ? get(p, p.withNpc) : null);
  const ofRel = (p, rel) => list(p).filter(n => n.rel === rel);

  const GROUPS = ["Family", "Friends", "Rivals", "Mentors", "Pets"]; // the "Sect" group is shown in the Sect tab
  function groups(p) {
    const order = ["father", "mother", "sibling", "partner", "child", "friend", "rival", "mentor", "pet"];
    return GROUPS.map(g => ({ name: g, people: list(p).filter(n => P().relations[n.rel].group === g).sort((a, b) => order.indexOf(a.rel) - order.indexOf(b.rel)) })).filter(g => g.people.length);
  }
  const any = p => list(p).some(n => n.rel !== "member");
  const members = p => ofRel(p, "member").sort((a, b) => b.rank - a.rank || b.realm - a.realm);

  /* ---------- text and conditions ---------- */
  function fill(p, s) {
    if (typeof s !== "string" || s.indexOf("{") < 0) return s;
    const n = cur(p), pr = PRON[(n && n.gender) || "other"];
    if (p.cast) s = s.replace(/\{(rich|bully|friend|crush|genius|foe)(?:\.(he|him|his))?\}/g, (m, role, w) => {
      const c = castNpc(p, role === "foe" ? p.castFoe : role);
      if (!c) return w ? PRON.other[["he", "him", "his"].indexOf(w)] : "someone";
      return w ? PRON[c.gender || "other"][["he", "him", "his"].indexOf(w)] : c.name;
    });
    return s.replace(/\{name\}/g, n ? n.name : "someone").replace(/\{he\}/g, pr[0]).replace(/\{him\}/g, pr[1]).replace(/\{his\}/g, pr[2])
      .replace(/\{Rel\}/g, n ? P().relations[n.rel].label.toLowerCase() : "someone");
  }

  const COUNTS = { friends: "friend", rivals: "rival", pets: "pet", siblings: "sibling", mentors: "mentor" };
  const NPC_NUMS = ["npcAge", "npcBond", "npcRealm", "npcLevel", "npcMethods", "npcTalent"];
  const COUNT_NAMES = Object.keys(COUNTS).concat(["parentsAlive", "npcs"]);

  function value(p, name) {
    if (COUNTS[name]) return ofRel(p, COUNTS[name]).length;
    if (name === "parentsAlive") return ofRel(p, "father").length + ofRel(p, "mother").length;
    if (name === "npcs") return list(p).filter(n => n.rel !== "member").length;
    const n = cur(p);
    if (!n) return 0;
    switch (name) {
      case "npcAge": return n.age;
      case "npcBond": return n.bond;
      case "npcRealm": return n.realm;
      case "npcLevel": return n.level || 0;
      case "npcMethods": return (n.methods || []).length;
      case "npcTalent": return n.talent || 0;
      case "npcRank": return n.rank || 0;
      case "rankGap": return n.rel === "member" ? (n.rank || 0) - G.sects.rank(p) : 0;
    }
    return 0;
  }

  // "npc:cultivator", "npc:male", "npc:female", "npc:old" (>= 60), "npc:young" (< 18), "npc:proud" (any trait)
  function test(p, arg) {
    const n = cur(p);
    if (!n) return false;
    switch (arg) {
      case "cultivator": return !!n.cultivator;
      case "male": case "female": return n.gender === arg;
      case "old": return n.age >= 60;
      case "young": return n.age < 18;
    }
    return n.trait === arg || !!(n.flags && n.flags[arg]);
  }
  const TRAITS = () => P().traits;
  const npcArgOk = arg => ["cultivator", "male", "female", "old", "young", "backer"].includes(arg) || TRAITS().includes(arg);

  /* ---------- passive effects ---------- */
  // Pets that trust you help a little.
  function mod(p, key) {
    if (!p.people) return 0;
    let s = 0;
    for (const n of p.people) {
      if (n.rel !== "pet" || n.bond < 40) continue;
      const sp = P().pets.find(x => x.id === n.species);
      if (sp && sp.mods[key]) s += sp.mods[key] * (1 + (n.level || 0) * 0.15);
    }
    return s;
  }

  /* ---------- years pass ---------- */
  // Returns log lines [{text, cls}].
  function yearly(p) {
    ensure(p);
    const out = [];
    p.people = p.people.filter(n => {
      n.age++;
      if (n.age >= n.lifespan) {
        const word = n.rel === "pet" ? " has passed away, loyal to the end." : n.cultivator && n.age >= 100 ? " has returned to the dust after a long road." : " has passed away.";
        out.push({ text: n.name + " (your " + P().relations[n.rel].label.toLowerCase() + ")" + word, cls: n.bond >= 50 || n.rel === "pet" ? "bad" : "dim" });
        if (n.bond >= 60) p.stats.luck = G.stats.clampStat(p, "luck", p.stats.luck - 2);
        return false;
      }
      return true;
    });
    p.people.forEach(n => {
      if (!n.immutable && n.cultivator && n.rel !== "pet" && n.rel !== "member" && n.realm < D.realms.length - 2 && n.realm <= p.realm + 1 && U.chance(cfg().npcGrowth + (n.rel === "rival" ? 0.015 : 0))) {
        n.realm++; n.lifespan += D.realms[n.realm].life;
        n.stats = genStats(n.realm, n.rel, n);
        n.status = statusFor(n, p);
        if (n.methods.length < 3 && U.chance(0.5)) n.methods = n.methods.concat(randomArts(n.realm).filter(a => !n.methods.includes(a)).slice(0, 1));
        if (n.rel === "rival" || n.rel === "friend" || n.rel === "mentor") out.push({ text: n.name + " (" + P().relations[n.rel].label.toLowerCase() + ") breaks through to " + D.realms[n.realm].name + ".", cls: n.rel === "rival" ? "dim" : "good" });
      }
      if ((n.rel === "friend" || n.rel === "sibling") && p.age - (n.seen || 0) >= cfg().driftYears && n.bond > 20 && U.chance(0.35)) n.bond--;
    });
    p.children.forEach(c => { if (typeof c.bond !== "number") c.bond = 50; });
    if (G.lifestyles && G.lifestyles.enabled()) {
      const ls = G.lifestyles, lid = ls.mainId(p), lt = ls.tier(p);
      if (lt >= 2) {
        const exp = ls.exposureRisk(p);
        if (exp && U.chance(exp)) {
          const cand = p.people.filter(n => (n.rel === "friend" || n.rel === "member") && n.bond > 12);
          if (cand.length) {
            const victim = U.pick(cand);
            victim.bond = Math.max(0, victim.bond - 4);
            out.push({ text: victim.name + " catches a cold glimpse behind your polite smile.", cls: "bad" });
          }
        }
        p.people.forEach(n => {
          if (n.immutable || n.rel === "pet") return;
          if ((lid === "saint" || lid === "knight_errant") && (n.rel === "friend" || n.rel === "mentor") && n.bond < 90 && U.chance(0.18)) n.bond++;
          else if (lid === "loyal_disciple" && n.rel === "member" && n.bond < 85 && U.chance(0.22)) n.bond++;
          else if (lid === "demon" && (n.rel === "friend" || n.rel === "mentor") && n.bond > 15 && U.chance(0.18)) n.bond--;
        });
      }
    }
    out.push.apply(out, rosterYearly(p));
    return out;
  }

  /* ---------- the sect roster ---------- */
  function newMember(p, rank) {
    const sect = G.sects.current(p), rd = sect.ranks[rank];
    const realm = U.clamp(rd.minRealm + U.rand(0, 1), 0, D.realms.length - 1);
    const n = make(p, "member", { cultivator: true, realm, age: Math.max(14, 14 + realm * 18 + U.rand(0, 14)), bond: U.rand(15, 40) });
    n.rank = rank;
    return n;
  }

  // Fills the sect with disciples, seeding any static sect/cult members first.
  function sectRoster(p) {
    ensure(p);
    p.people = p.people.filter(n => n.rel !== "member");
    const per = G.data.balance.sect.roster.perRank.slice(), sect = G.sects.current(p);
    if (G.characters) {
      G.characters.forSect(p.sect).forEach(sc => {
        const rk = typeof sc.sectRank === "number" ? U.clamp(sc.sectRank, 0, sect.ranks.length - 1) : 0;
        const n = G.characters.spawn(p, sc.id, { rel: "member" });
        if (n) { n.rank = rk; if (per[rk] > 0) per[rk]--; }
      });
    }
    sect.ranks.forEach((r, i) => { for (let k = 0; k < (per[i] || 0); k++) newMember(p, i); });
  }

  // Leaving the sect: close friends stay friends, everyone else is gone.
  function clearRoster(p) {
    ensure(p);
    p.people = p.people.filter(n => {
      if (n.rel !== "member") return true;
      if (n.bond >= 50 && p.people.filter(x => x.rel === "friend").length < (cfg().maxPerRel.friend || 8)) { n.rel = "friend"; return true; }
      return false;
    });
  }

  function rosterYearly(p) {
    const out = [];
    if (!p.sect) return out;
    const rc = G.data.balance.sect.roster, sect = G.sects.current(p);
    let merit = 0;
    p.people.forEach(n => {
      if (n.rel !== "member") return;
      if (n.rank < sect.ranks.length - 1 && U.chance(rc.promoteChance * (n.rank >= 4 ? 0.3 : 1))) {
        n.rank++; n.realm = Math.max(n.realm, Math.min(D.realms.length - 1, sect.ranks[n.rank].minRealm));
        n.lifespan = Math.max(n.lifespan, n.age + 30 + n.realm * 20);
        if (n.methods.length < 3) n.methods = n.methods.concat(randomArts(n.realm).filter(a => !n.methods.includes(a)).slice(0, 1));
        if (n.bond >= 40) out.push({ text: n.name + " has been promoted to " + sect.ranks[n.rank].name + ".", cls: "dim" });
      }
      if (n.flags.backer && n.bond >= 40) merit += U.rand(rc.backerMerit[0], rc.backerMerit[1]);
    });
    if (merit) { p.merit = (p.merit || 0) + merit; out.push({ text: "Your backers in the sect speak well of you.", cls: "good" }); }
    if (p.people.filter(n => n.rel === "member").length < rc.maxMembers && U.chance(rc.recruitChance)) newMember(p, 0);
    return out;
  }

  /* ---------- changing people ---------- */
  const val = (v, p) => (Array.isArray(v) ? U.rand(v[0], v[1]) : typeof v === "number" ? v : 0);

  // ops: bond, talent, level, realm, die, leave, rel, setFlags, teach, cultivator. Returns text fragments for the log.
  function apply(p, ops) {
    const n = cur(p);
    if (!n || !ops) return [];
    const parts = [];
    const bondD = ops.bond === undefined ? 0 : val(ops.bond, p);
    if (n.virtual) {
      if (n.id === "partner") {
        const pt = p.partner;
        if (bondD) { const b = pt.bond; pt.bond = U.clamp(b + bondD, 0, 100); if (pt.bond !== b) parts.push(pt.name + " bond " + (pt.bond - b > 0 ? "+" : "") + (pt.bond - b)); }
        if (ops.die) { p.partner = null; p.flags.widowed = p.age; parts.push(pt.name + " is gone"); }
        else if (ops.leave) { p.partner = null; p.flags.partnerLeft = p.age; parts.push(pt.name + " leaves you"); }
        if (ops.realm) pt.realmBonus = (pt.realmBonus || 0) + ops.realm;
      } else {
        const idx = parseInt(n.id.split(":")[1], 10), c = p.children[idx];
        if (!c) return parts;
        if (bondD) { const b = c.bond; c.bond = U.clamp(b + bondD, 0, 100); if (c.bond !== b) parts.push(c.name + " bond " + (c.bond - b > 0 ? "+" : "") + (c.bond - b)); }
        if (ops.talent) { const b = c.talent; c.talent = U.clamp(b + val(ops.talent, p), 1, 100); if (c.talent !== b) parts.push(c.name + " talent " + (c.talent - b > 0 ? "+" : "") + (c.talent - b)); }
        if (ops.die || ops.leave) { p.children.splice(idx, 1); parts.push(c.name + " is gone"); }
      }
      return parts;
    }
    if (bondD) { const b = n.bond; n.bond = U.clamp(b + bondD, 0, 100); if (n.bond !== b) parts.push(n.name + " bond " + (n.bond - b > 0 ? "+" : "") + (n.bond - b)); }
    if (ops.level) { n.level = U.clamp((n.level || 0) + ops.level, 0, 10); parts.push(n.name + " grows stronger"); }
    if (ops.realm && n.cultivator) { n.realm = U.clamp(n.realm + ops.realm, 0, D.realms.length - 1); parts.push(n.name + (ops.realm > 0 ? " advances" : " is set back") + " (" + D.realms[n.realm].name + ")"); }
    if (ops.cultivator && !n.cultivator) { n.cultivator = true; n.realm = Math.max(1, n.realm); n.methods = randomArts(n.realm); n.lifespan += 60; parts.push(n.name + " begins to cultivate"); }
    if (ops.rel) { n.rel = ops.rel; parts.push(n.name + " is now your " + P().relations[ops.rel].label.toLowerCase()); }
    if (ops.marry && !p.partner) {
      p.partner = { name: n.name, bond: Math.max(60, n.bond), cultivator: !!n.cultivator, age: n.age, lifespan: n.lifespan, gender: n.gender, trait: n.trait, flags: n.flags || {} };
      p.people = p.people.filter(x => x.id !== n.id);
      p.flags.married = p.age;
      parts.push(n.name + " is now your partner");
      return parts;
    }
    if (ops.setFlags) ops.setFlags.forEach(f => (n.flags[f] = p.age));
    if (ops.teach && n.cultivator) {
      const mine = G.paths.held(p).map(e => e.id).filter(id => G.paths.isMethod(G.paths.def(id)) && G.paths.def(id).kind === "method" && !n.methods.includes(id));
      if (mine.length && n.methods.length < 3) { const id = U.pick(mine); n.methods.push(id); parts.push(n.name + " learns " + G.paths.def(id).name); }
    }
    n.seen = p.age;
    if (ops.die || ops.leave) {
      p.people = p.people.filter(x => x.id !== n.id);
      parts.push(n.name + (ops.die ? " is gone" : " goes away"));
    }
    return parts;
  }

  /* ---------- events about a person ---------- */
  const matchRel = (n, rel) => (Array.isArray(rel) ? rel : [rel]).some(r => r === "any" || r === n.rel || (r === "parent" && (n.rel === "father" || n.rel === "mother")));

  // Everyone an event's "with" clause could be about.
  function candidates(p, w) {
    const keep = p.withNpc, out = [];
    list(p).forEach(n => {
      if (!matchRel(n, w.rel)) return;
      p.withNpc = n.id;
      if (G.cond.testAll(p, w.if)) out.push(n);
    });
    p.withNpc = keep;
    return out;
  }
  const bindEvent = (p, ev) => { const c = candidates(p, ev.with); p.withNpc = c.length ? U.pick(c).id : null; return !!c.length; };

  /* ---------- social actions ---------- */
  const budget = p => Math.max(0, cfg().actionsPerYear - (p.social || 0));

  // Every action for this person, each with whether it can be taken now.
  function actions(p, id) {
    const n = get(p, id);
    if (!n) return [];
    const keep = p.withNpc;
    p.withNpc = id;
    const out = P().relations[n.rel].actions.filter(a => G.cond.testAll(p, a.if)).map(a => {
      let why = "";
      if (a.gold && p.gold < a.gold) why = "Needs " + a.gold + " gold";
      else if (a.item && G.items.count(p, a.item) < 1) why = "Needs a " + G.items.def(a.item).name;
      else if (!p.alive) why = "";
      else if (budget(p) <= 0) why = "You have no time left this year";
      else if (p.pending) why = "Finish what you are doing first";
      return { a, ok: !why, why, label: fill(p, a.label), desc: a.desc ? fill(p, a.desc) : "" };
    });
    p.withNpc = keep;
    return out;
  }

  // A fighter definition for battles against this person (see battle.js).
  function fightDef(p, who) {
    const n = who || cur(p);
    if (!n) return null;
    const realm = n.cultivator ? n.realm : 0;
    return { id: "npc", npc: true, name: n.name, kind: "person", realm, hp: 1, dmg: 0.55 + 0.2 * realm, power: realm * 2, luck: 15,
      methods: n.cultivator ? n.methods.slice() : [], moves: [], intro: n.name + " faces you.", id_npc: n.id };
  }

  G.people = { ensure, ensureNpcStats, genStats, statusFor, make, meet, birthFamily, heirFamily, list, get, cur, ofRel, groups, any, members, sectRoster, clearRoster, fill, makeCast, castNpc, castBond, CAST, value, test, npcArgOk, mod, yearly, apply, candidates, bindEvent, actions, budget, fightDef,
    NPC_NUMS, COUNT_NAMES, PRON };
})();
