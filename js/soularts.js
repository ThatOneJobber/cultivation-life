/* Soul arts: four great manuals that bend what it means to live and die. No DOM access.
   Settings live in data/balance.json -> soulArts ("enabled": 0 switches them all off).

     Borrowed Skin Scripture (body_snatcher)   after you beat a human foe, you may try to take over their body and life.
                                               Only one stolen body at a time; the old one is simply discarded.
     Millennium Life Scripture (millennium_life) lay and hide soul-eggs. A ripe egg turns death into rebirth as a mortal.
     Symbiotic Parasite Canon (parasite_host)   ride inside another person, unable to steer, draining them each year,
                                               then drop the husk and try to rebuild your own body.
     Clock-Turning Regression Canon (regressor) when you die the clock turns back; you keep stats, gold and manuals,
                                               while relationships and fame return to how they stood then.

   State (p.soul): { eggs[{site, years, laid}], reborn, snaps[], regress:{used}, host|null, bodies, lastSnatch }
   p.snatchOffer holds the body on offer while p.pending is "__snatch__"; p.pending is "__hosted__" while riding a host.
   The engine calls intercept() when a character is about to die. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const IDS = { snatch: "body_snatcher", egg: "millennium_life", host: "parasite_host", regress: "regressor" };
  const SNATCH = "__snatch__", HOSTED = "__hosted__";
  const cfg = () => G.data.balance.soulArts;
  const ST = () => G.stats;
  const PA = () => G.paths;
  const enabled = () => !!cfg() && cfg().enabled !== 0;
  const at = (arr, r) => arr[Math.max(0, Math.min(arr.length - 1, r - 1))];
  const log = (text, cls, fx) => G.state.addLog(text, cls || "", fx || "");

  function ensure(p) {
    if (!p.soul || typeof p.soul !== "object") p.soul = {};
    const s = p.soul;
    if (!Array.isArray(s.eggs)) s.eggs = [];
    if (!Array.isArray(s.snaps)) s.snaps = [];
    if (typeof s.reborn !== "number") s.reborn = 0;
    if (!s.regress) s.regress = { used: 0 };
    if (typeof s.bodies !== "number") s.bodies = 0;
    if (typeof s.lastSnatch !== "number") s.lastSnatch = -99;
    if (s.host === undefined) s.host = null;
    if (p.snatchOffer === undefined) p.snatchOffer = null;
    return s;
  }
  // Is this manual held and not silenced (Prohibition Land silences the others)?
  const active = (p, id) => enabled() && PA().has(p, id) && !PA().isSuppressed(p, { id, origin: id });
  const rank = (p, id) => (active(p, id) ? Math.max(1, PA().tierOf(p, id)) : 0);
  const hosted = p => !!(p.soul && p.soul.host);
  const clearPrompts = p => { p.pending = null; p.queued = null; p.battle = null; p.raid = null; p.snatchOffer = null; p.withNpc = null; p.onMission = false; p.manualOffer = null; p.offers = null; p.tameOffer = null; p.realityTrap = null; p.negotiate = null; p.board = null; };
  const fullHealth = (p, pct) => { p.stats.health = ST().round1(ST().maxHearts(p) * pct); };

  /* ---------------------------------------------------------------- the regressor */
  const SNAP_KEYS = ["people", "partner", "children", "sect", "sectRank", "merit", "contract", "school", "staticNpcs", "cast", "nextNpc", "estate"];
  const seenFlags = f => { const o = {}; Object.keys(f || {}).forEach(k => { if (k.indexOf("seen_") === 0) o[k] = f[k]; }); return o; };

  // Called at the start of every year: remember how your relationships and fame stood.
  function preYear(p) {
    const rk = rank(p, IDS.regress);
    if (!rk || hosted(p)) return;
    const s = ensure(p), sp = at(cfg().regress.spacing, rk), last = s.snaps[s.snaps.length - 1];
    if (last && p.age >= last.age && p.age - last.age < sp) return;
    const snap = { age: p.age, influence: p.stats.influence, social: p.stats.social, flags: {}, d: {} };
    Object.keys(p.flags || {}).forEach(k => { if (k.indexOf("seen_") !== 0) snap.flags[k] = p.flags[k]; });
    SNAP_KEYS.forEach(k => { if (p[k] !== undefined) snap.d[k] = JSON.stringify(p[k]); });
    s.snaps.push(snap);
    const keepFrom = p.age - at(cfg().regress.years, rk) - sp - 1;
    s.snaps = s.snaps.filter(x => x.age >= keepFrom);
  }
  const regressUsesLeft = p => { const rk = rank(p, IDS.regress); return rk ? Math.max(0, at(cfg().regress.uses, rk) - ensure(p).regress.used) : 0; };

  function regress(p) {
    const s = ensure(p), rk = rank(p, IDS.regress), yrs = at(cfg().regress.years, rk), diedAt = p.age;
    const target = Math.max(0, p.age - yrs);
    const cands = s.snaps.filter(x => x.age <= target);
    const snap = cands.length ? cands[cands.length - 1] : s.snaps[0] || null;
    s.regress.used++;
    clearPrompts(p);
    p.deathCause = null;
    if (snap) {
      const seen = seenFlags(p.flags);
      SNAP_KEYS.forEach(k => { if (snap.d[k] !== undefined) p[k] = JSON.parse(snap.d[k]); else delete p[k]; });
      p.flags = Object.assign({}, snap.flags, seen);
      p.stats.influence = snap.influence; p.stats.social = snap.social;
      p.age = snap.age;
      s.snaps = s.snaps.filter(x => x.age <= snap.age);
    } else p.age = target;
    p.meditated = false; p.duty = false; p.social = 0; p.acts = 0; p.affairs = 0;
    p.status = [];
    if (p.lifespan <= p.age + 1) p.lifespan = p.age + 2;
    fullHealth(p, 0.9);
    if (G.people) G.people.ensure(p);
    if (G.school) G.school.ensure(p);
    log("⏪ You die, and the clock turns back. You open your eyes at age " + p.age + ", " + (diedAt - p.age) + " year" + (diedAt - p.age === 1 ? "" : "s") + " earlier, with every stat, coin and manual intact. People and fame stand as they did then. (" + regressUsesLeft(p) + " regression" + (regressUsesLeft(p) === 1 ? "" : "s") + " left this life.)", "event");
    return true;
  }

  /* ---------------------------------------------------------------- millennium life: eggs */
  const maxEggs = p => { const rk = rank(p, IDS.egg); return rk ? at(cfg().eggs.max, rk) : 0; };
  const siteDef = id => cfg().eggs.sites.find(x => x.id === id) || null;
  const rebirthRealm = p => at(cfg().eggs.rebirthRealm, Math.max(1, rank(p, IDS.egg)));
  const eggCost = p => cfg().eggs.goldPerEgg * (ensure(p).eggs.length + 1);
  function siteOk(p, site) {
    if (!site) return "Unknown place.";
    if (site.needSect && !p.sect) return "You need to belong to a sect.";
    if (site.minRealm && p.realm < site.minRealm) return "Needs " + G.data.realms[site.minRealm].name + " realm.";
    if (site.minRank && rank(p, IDS.egg) < site.minRank) return "Needs rank " + site.minRank + " in this manual.";
    return "";
  }
  function eggIssue(p, siteId) {
    if (!rank(p, IDS.egg) || !p.alive || p.pending) return "Not now.";
    const s = ensure(p), site = siteDef(siteId), E = cfg().eggs;
    if (s.eggs.length >= maxEggs(p)) return "You cannot hold more than " + maxEggs(p) + " egg" + (maxEggs(p) === 1 ? "" : "s") + " at this rank.";
    const why = siteOk(p, site);
    if (why) return why;
    if (p.gold < eggCost(p) + site.gold) return "You need " + (eggCost(p) + site.gold) + " gold.";
    if (p.qi < E.qi) return "You need " + E.qi + " qi.";
    return "";
  }
  function createEgg(p, siteId) {
    if (eggIssue(p, siteId)) return false;
    const s = ensure(p), site = siteDef(siteId), E = cfg().eggs, cost = eggCost(p) + site.gold;
    p.gold -= cost; p.qi -= E.qi;
    p.stats.health = Math.max(1, ST().round1(p.stats.health - ST().maxHearts(p) * E.healthPct));
    s.eggs.push({ site: siteId, years: 0, laid: p.age });
    log("You press a part of your soul into an egg and hide it: " + site.name.toLowerCase() + ".", "event", "Gold -" + cost + ", Qi -" + E.qi);
    return true;
  }
  function moveEgg(p, idx, siteId) {
    const s = ensure(p), e = s.eggs[idx], site = siteDef(siteId);
    if (!rank(p, IDS.egg) || !p.alive || p.pending || !e || !site || e.site === siteId || siteOk(p, site) || p.gold < site.gold) return false;
    p.gold -= site.gold; e.site = siteId;
    log("You carry an egg to a new hiding place: " + site.name.toLowerCase() + ".", "event", site.gold ? "Gold -" + site.gold : "");
    return true;
  }
  function eggsYearly(p) {
    const s = ensure(p);
    if (!s.eggs.length) return;
    const E = cfg().eggs, rk = rank(p, IDS.egg), kept = [];
    s.eggs.forEach(e => {
      const site = siteDef(e.site) || E.sites[0];
      if (U.chance(Math.min(0.999, site.safe + E.rankSafe * rk))) { e.years++; kept.push(e); if (e.years === E.incubate) log("One of your soul-eggs has ripened.", "good"); }
      else log("A soul-egg hidden in " + site.name.toLowerCase() + " is lost: cracked, stolen or spoiled.", "bad");
    });
    s.eggs = kept;
  }
  const ripeEgg = p => ensure(p).eggs.filter(e => e.years >= cfg().eggs.incubate).sort((a, b) => b.years - a.years)[0] || null;

  function rebirth(p) {
    const s = ensure(p), egg = ripeEgg(p), E = cfg().eggs;
    if (!egg) return false;
    s.eggs.splice(s.eggs.indexOf(egg), 1);
    const R = rebirthRealm(p), D = G.data, r1 = ST().round1, cl = (k, v) => ST().clampStat(p, k, v);
    clearPrompts(p);
    p.deathCause = null;
    const heavenly = D.roots.length - 1;
    p.root = U.chance(0.05) ? heavenly : U.rand(0, heavenly - 1);
    p.age = 0; p.realm = Math.min(R, D.realms.length - 1); p.qi = 0;
    let bonus = 0;
    PA().held(p).forEach(e => { const d = PA().def(e.id); if (d && !PA().isMethod(d)) for (let t = 1; t <= e.tier; t++) bonus += G.data.paths.config.lifespanPerTier[t - 1] || 0; });
    const karmaCfg = D.balance.karma;
    p.lifespan = 60 + U.rand(0, 20) + Math.min(karmaCfg.lifespanCap, Math.floor(G.state.meta.karma / karmaCfg.lifespanPerKarma)) + bonus;
    ["intelligence", "luck", "mind", "proficiency", "ruthlessness", "detachment"].forEach(k => { p.stats[k] = cl(k, p.stats[k] * E.keepStats); });
    p.stats.looks = cl("looks", r1(28 + U.random() * 46));
    p.stats.social = cl("social", r1(30 + U.random() * 40));
    p.stats.charisma = cl("charisma", r1(28 + U.random() * 42));
    p.stats.influence = cl("influence", r1(5 + U.random() * 20));
    p.stats.river = cl("river", r1(25 + U.random() * 35));
    p.stats.steel = cl("steel", r1(25 + U.random() * 35));
    p.stats.body = cl("body", r1(30 + U.random() * 35));
    p.gold = 10; p.inv = {}; p.refine = {};
    G.items.SLOTS.forEach(sl => { p.equip[sl] = null; });
    p.sect = null; p.sectRank = 0; p.merit = 0; p.contract = null;
    p.partner = null; p.children = []; p.people = []; p.nextNpc = 1; p.social = 0; p.cast = null;
    p.status = []; p.estate = { land: 0, disciples: 0 }; p.tamedBeasts = []; p.school = null; p.staticNpcs = {};
    p.flags = seenFlags(p.flags);
    p.background = "commoner"; p.meditated = false; p.duty = false; p.acts = 0; p.affairs = 0; p.bodyRestored = false;
    s.regress.used = 0; s.snaps = []; s.reborn++;
    G.people.ensure(p);
    G.people.birthFamily(p, false, null);
    if (G.characters) G.characters.ensure(p);
    if (G.school) G.school.ensure(p);
    fullHealth(p, 0.9);
    log("🥚 Your soul-egg cracks open. You are born again as a mortal" + (R ? " with a stirring of " + D.realms[p.realm].name + " power" : "") + ", every manual you ever learned still in your bones. " + s.eggs.length + " egg" + (s.eggs.length === 1 ? "" : "s") + " remain.", "event");
    return true;
  }

  // Called by the engine when someone is about to die. Returns true if death was escaped.
  function intercept(p) {
    if (!enabled() || p.retired || hosted(p)) return false;
    ensure(p);
    if (regressUsesLeft(p) > 0 && regress(p)) return true;
    if (rank(p, IDS.egg) && ripeEgg(p) && rebirth(p)) return true;
    return false;
  }

  /* ---------------------------------------------------------------- body snatching */
  function snatchChance(p, realm) {
    const c = cfg().snatch, rk = rank(p, IDS.snatch);
    const gap = Math.max(0, realm - p.realm);
    return U.clamp(c.baseChance + c.perRank * rk + Math.max(0, (p.stats.mind || 0) - 50) / c.mindDiv - c.realmGapPenalty * gap, c.min, c.max);
  }
  const snatchQiKeep = p => { const c = cfg().snatch; return Math.min(0.95, c.qiKeepBase + c.qiKeepPerRank * rank(p, IDS.snatch)); };
  function offerSnatch(p, foeD, foeRealm, name, npc) {
    const rk = rank(p, IDS.snatch);
    if (!rk || p.raid || p.snatchOffer || hosted(p)) return false;
    const s = ensure(p), c = cfg().snatch;
    if (p.age - s.lastSnatch < c.cooldownYears) return false;
    const person = npc && npc.rel !== "pet" && !npc.virtual;
    if (!person && !(foeD && foeD.kind === "human")) return false;
    if (foeRealm > p.realm + 1 + Math.floor(rk / c.realmRankSteps)) return false;
    const D = G.data;
    const age = person ? Math.max(14, npc.age) : U.rand(19, 48);
    const realm = person ? npc.realm || 0 : foeRealm;
    p.snatchOffer = {
      name: person ? npc.name : name,
      gender: person ? npc.gender : U.pick(["male", "female"]),
      age, realm,
      lifespan: person ? Math.max(npc.lifespan, age + 20) : age + U.rand(c.lifeBase[0], c.lifeBase[1]) + realm * c.lifePerRealm,
      looks: person && npc.stats ? npc.stats.looks : U.rand(28, 85),
      root: U.rand(0, D.roots.length - 2),
      gold: U.rand(c.goldPerRealm[0], c.goldPerRealm[1]) * (1 + realm),
      methods: ((person ? npc.methods : foeD && foeD.methods) || []).slice(0, 2),
      npcId: person ? npc.id : null,
      chance: snatchChance(p, realm)
    };
    return true;
  }
  // The engine asks this each time it is free to show a prompt.
  function nextPrompt(p) {
    if (p.snatchOffer && !p.pending && !p.battle) { p.pending = SNATCH; return true; }
    return false;
  }
  function declineSnatch(p) {
    const o = p.snatchOffer;
    if (!o || p.pending !== SNATCH) return false;
    p.snatchOffer = null; p.pending = null;
    log("You let " + o.name + " go. A body is a heavy thing to wear.", "dim");
    return true;
  }
  function acceptSnatch(p) {
    const o = p.snatchOffer, s = ensure(p), c = cfg().snatch;
    if (!o || p.pending !== SNATCH) return false;
    p.snatchOffer = null; p.pending = null;
    s.lastSnatch = p.age;
    const st = p.stats, cl = (k, v) => ST().clampStat(p, k, v);
    st.ruthlessness = cl("ruthlessness", st.ruthlessness + 6);
    if (o.npcId) p.people = p.people.filter(n => n.id !== o.npcId);
    if (!U.chance(o.chance)) {
      st.karma = cl("karma", st.karma - 3);
      p.stats.health = Math.max(1, ST().round1(p.stats.health - ST().maxHearts(p) * c.failHealthPct));
      G.status.add(p, "soul_wound");
      log("Your will slips against " + o.name + "'s. The soul-grip tears apart and the body dies in your hands, leaving you wounded.", "bad", "Karma -3");
      return true;
    }
    const oldAge = p.age;
    p.age = o.age; p.lifespan = o.lifespan; p.gender = o.gender; p.root = o.root;
    s.lastSnatch = p.age;
    st.looks = cl("looks", o.looks);
    st.body = cl("body", 30 + U.rand(0, 20) + o.realm * c.bodyPerRealm);
    p.qi = Math.floor(p.qi * snatchQiKeep(p));
    p.gold += o.gold; p.status = [];
    st.karma = cl("karma", st.karma - 4);
    // the soul stays, but the face and the kin are different
    (p.children || []).forEach(ch => { ch.born += o.age - oldAge; });
    p.people.forEach(n => { n.bond = Math.max(0, n.bond - c.bondPenalty); });
    if (p.partner) p.partner.bond = Math.max(0, p.partner.bond - c.bondPenalty);
    (p.children || []).forEach(ch => { ch.bond = Math.max(0, (ch.bond || 50) - c.bondPenalty); });
    p.people = p.people.filter(n => ["father", "mother", "sibling"].indexOf(n.rel) < 0);
    const kin = [];
    if (o.age <= 55) ["father", "mother"].forEach(rel => { if (U.chance(0.7)) kin.push(G.people.make(p, rel, { age: p.age + U.rand(20, 30), bond: U.rand(28, 42) }).name); });
    if (U.chance(0.5)) kin.push(G.people.make(p, "sibling", { age: Math.max(1, p.age + U.rand(-5, 5)), bond: U.rand(28, 45) }).name);
    let manual = null;
    const mid = o.methods.find(m => PA().def(m) && !PA().has(p, m));
    if (mid && PA().held(p).filter(e => e.borrowed).length < cfg().host.maxBorrowed) {
      const entry = { id: mid, origin: mid, years: 0, tier: 1, picks: [], pending: [], devoured: true, borrowed: true };
      p.paths.push(entry); PA().settle(p, entry); manual = PA().def(mid).name;
    }
    fullHealth(p, 0.9);
    s.bodies++;
    log("🎭 Your soul pours into " + o.name + "'s body and takes hold. You are " + p.age + " years old, " + (o.gender === "male" ? "a man" : "a woman") + " with " + o.name + "'s face. The old body crumbles to dust." + (kin.length ? " Kin who believe you are theirs: " + kin.join(", ") + "." : ""), "event", [o.gold ? "Gold +" + o.gold : "", manual ? "Memory of " + manual : "", "Qi kept " + Math.round(snatchQiKeep(p) * 100) + "%"].filter(Boolean).join(", "));
    return true;
  }

  /* ---------------------------------------------------------------- parasite host */
  const needFor = (p, h) => { const c = cfg().host; return Math.max(15, c.needBase + c.needPerRealm * h.realm - c.needPerRank * rank(p, IDS.host)); };
  function enterChance(p, n) { const c = cfg().host; return U.clamp(c.enterBase + c.enterPerRank * rank(p, IDS.host) - c.realmGapPenalty * Math.max(0, (n.realm || 0) - p.realm), 0.1, 0.95); }
  function canHost(p) { return !!rank(p, IDS.host) && p.alive && !p.pending && !hosted(p); }
  function hostCandidates(p) {
    if (!canHost(p)) return [];
    return (p.people || []).filter(n => n.rel !== "pet" && n.age >= 1 && n.age < n.lifespan - 2).map(n => ({ id: n.id, name: n.name, rel: n.rel, age: n.age, realm: n.realm || 0, cultivator: !!n.cultivator, chance: enterChance(p, n) }));
  }
  function enterHost(p, id) {
    if (!canHost(p)) return false;
    const n = (p.people || []).find(x => x.id === id);
    if (!n || n.rel === "pet") return false;
    const s = ensure(p);
    if (!U.chance(enterChance(p, n))) {
      p.stats.health = Math.max(1, ST().round1(p.stats.health - ST().maxHearts(p) * 0.25));
      n.bond = Math.max(0, n.bond - 20);
      log("You try to slip into " + n.name + ", but their spirit throws you out. Your soul reels, and they look at you strangely.", "bad", "Bond -20");
      return true;
    }
    s.host = { id: n.id, name: n.name, gender: n.gender, rel: n.rel, age: n.age, lifespan: n.lifespan, realm: n.realm || 0, methods: (n.methods || []).slice(), vigor: 100, essence: 0, years: 0, ownAge: p.age, ownLifespan: p.lifespan };
    p.pending = HOSTED;
    log("👁 You let go of your own body and slip into " + n.name + ". You can only watch now, and take what you need.", "event");
    return true;
  }
  function hostLoot(p, h) {
    const c = cfg().host, s = ensure(p);
    if (!U.chance(c.lootChance + c.lootPerRealm * h.realm)) return;
    const borrowed = PA().held(p).filter(e => e.borrowed).length;
    if (U.chance(0.55) && borrowed < c.maxBorrowed) {
      const cap = Math.min(4, 1 + h.realm);
      let id = h.methods.find(m => PA().def(m) && PA().def(m).kind === "method" && !PA().has(p, m));
      if (!id) { const pool = PA().methods().filter(d => d.grade <= cap && !d.chosen && !d.talent && !PA().has(p, d.id)); if (pool.length) id = U.pick(pool).id; }
      if (id) {
        const entry = { id, origin: id, years: 0, tier: 1, picks: [], pending: [], devoured: true, borrowed: true };
        p.paths.push(entry); PA().settle(p, entry);
        log("Your host stumbles on a manual, and its lessons seep into you as well: " + PA().def(id).name + ".", "good");
        return;
      }
    }
    const ia = U.rand(1, 3), ma = U.rand(1, 3);
    p.stats.intelligence = ST().clampStat(p, "intelligence", p.stats.intelligence + ia);
    p.stats.mind = ST().clampStat(p, "mind", p.stats.mind + ma);
    log("Your host picks up a peculiar piece of knowledge, and it becomes yours too.", "good", "Intelligence +" + ia + ", Mind +" + ma);
  }
  function hostStatus(p) {
    const h = hosted(p) ? p.soul.host : null;
    if (!h) return null;
    const need = needFor(p, h), c = cfg().host, frac = Math.min(1, h.essence / need);
    const chance = U.clamp(c.rebuildBase + c.rebuildFull * frac + c.rebuildPerRank * rank(p, IDS.host), 0.05, 0.97);
    return { h, need, frac, chance, ready: h.years >= c.minYears && h.essence >= need };
  }
  function hostYear(p) {
    if (!hosted(p) || p.pending !== HOSTED) return false;
    const h = p.soul.host, c = cfg().host, rk = Math.max(1, rank(p, IDS.host));
    h.years++; h.age++;
    h.vigor -= c.vigorLossBase + c.vigorLossPerRealm * h.realm;
    const gain = Math.round((c.essenceBase + c.essencePerRealm * h.realm) * (0.8 + c.essenceRankBonus * rk));
    h.essence += gain;
    const qi = Math.round(c.qiBase + c.qiPerRealm * h.realm + c.qiPerRank * rk);
    p.qi += qi;
    p.stats.karma = ST().clampStat(p, "karma", p.stats.karma - c.karmaPerYear);
    log("Host year " + h.years + " (" + h.name + ", age " + h.age + "): " + U.pick(c.lines), "dim", "Qi +" + qi + ", " + h.name + " drained (vigor " + Math.max(0, Math.round(h.vigor)) + "%)");
    hostLoot(p, h);
    if (h.vigor <= 0) { log(h.name + " collapses, drained to a husk. Your shelter is failing.", "bad"); rebuild(p, true); }
    else if (h.age >= h.lifespan) { log(h.name + " dies of old age. You are forced out.", "bad"); rebuild(p, true); }
    return true;
  }
  function rebuild(p, forced) {
    const h = ensure(p).host;
    if (!h) return false;
    const st = hostStatus(p), c = cfg().host, cl = (k, v) => ST().clampStat(p, k, v);
    const chance = U.clamp(st.chance - (forced ? c.forcedPenalty : 0), 0.05, 0.97), ok = U.chance(chance);
    const n = (p.people || []).find(x => x.id === h.id);
    if (n) { if (h.vigor <= 0 || h.age >= h.lifespan) p.people = p.people.filter(x => x.id !== h.id); else { n.age = h.age; n.bond = Math.max(0, n.bond - 10); } }
    p.soul.host = null; p.pending = null;
    p.age = h.ownAge + Math.floor(h.years * c.ageShare); p.lifespan = h.ownLifespan; p.status = [];
    if (ok) {
      p.stats.body = cl("body", p.stats.body + c.successBody * (0.5 + st.frac));
      p.stats.mind = cl("mind", p.stats.mind + c.successMind * (0.5 + st.frac));
      fullHealth(p, 0.7);
      log("🧬 You drop " + h.name + " and weave a new body from what you drank. It is yours again, and stronger than before.", "good", "Body +" + Math.round(c.successBody * (0.5 + st.frac)) + ", Mind +" + Math.round(c.successMind * (0.5 + st.frac)));
    } else {
      p.qi = Math.floor(p.qi * 0.5);
      p.stats.body = cl("body", p.stats.body * (1 - c.failBodyLoss));
      p.stats.mind = cl("mind", p.stats.mind * (1 - c.failBodyLoss));
      fullHealth(p, c.failHealthPct);
      G.status.add(p, "soul_wound");
      log("The reconstruction fails halfway. You crawl out of the husk of " + h.name + " in a body that is barely there.", "bad", "Qi halved");
    }
    return true;
  }

  G.soulArts = { IDS, SNATCH, HOSTED, enabled, ensure, rank, active, hosted, preYear, intercept, regress, regressUsesLeft, maxEggs, siteDef, siteOk, eggCost, eggIssue, createEgg, moveEgg, eggsYearly, ripeEgg, rebirthRealm, rebirth, snatchChance, snatchQiKeep, offerSnatch, nextPrompt, acceptSnatch, declineSnatch, canHost, hostCandidates, enterChance, enterHost, hostStatus, hostYear, rebuild, yearly: eggsYearly };
})();
