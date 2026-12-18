/* The age-18 sect tournament and recruiter contracts. No DOM access.
   p.offers    [{ sect, tier, terms }] waiting for an answer (p.pending is "__offers__")
   p.contract  { sect, tier, until, dues, stipendMult, tax, leaveHp, lines[] } or null
   Tiers: "elite" (champion, or remarkable talent), "fair" (placed well), "standard" (what the sect can get away with). */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util, D = G.data;
  const PENDING = "__offers__";
  const RANKS = ["common", "rare", "epic", "legendary"];

  const due = p => p.age === 18 && !p.sect && !p.flags.tourney && p.alive;

  // Terms by alignment and tier. dues = share of your gold taken yearly; tax = health lost yearly.
  const TERMS = {
    righteous: { standard: { years: 6, dues: 0.05, stipendMult: 0.75, tax: 0, leaveHp: 20 }, fair: { years: 3, dues: 0, stipendMult: 1, tax: 0, leaveHp: 5 } },
    neutral: { standard: { years: 8, dues: 0.2, stipendMult: 0.5, tax: 0, leaveHp: 15 }, fair: { years: 4, dues: 0.08, stipendMult: 1, tax: 0, leaveHp: 5 } },
    demonic: { standard: { years: 12, dues: 0.15, stipendMult: 0.25, tax: 3, leaveHp: 50 }, fair: { years: 6, dues: 0.08, stipendMult: 0.75, tax: 2, leaveHp: 30 } }
  };
  const ELITE = { years: 0, dues: 0, stipendMult: 1.5, tax: 0, leaveHp: 0 };
  const LINES = {
    dues: t => Math.round(t.dues * 100) + "% of your gold is owed to the sect each year",
    stipend: t => t.stipendMult < 1 ? "stipend cut to " + Math.round(t.stipendMult * 100) + "%" : t.stipendMult > 1 ? "stipend +" + Math.round((t.stipendMult - 1) * 100) + "%" : "",
    years: (t, a) => t.years ? "bound for " + t.years + " years" + (a === "demonic" ? " by a blood oath" : "") : "free to leave at any time",
    tax: t => t.tax ? "the oath drains " + t.tax + " health every year" : "",
    leave: t => t.years && t.leaveHp ? "breaking the contract costs " + t.leaveHp + " health and a hunter on your trail" : ""
  };

  function termsFor(sect, tier) {
    const a = G.sects.def(sect).alignment, t = Object.assign({}, tier === "elite" ? ELITE : TERMS[a][tier]);
    t.lines = [LINES.years(t, a), t.dues ? LINES.dues(t) : "", LINES.stipend(t), LINES.tax(t), LINES.leave(t)].filter(Boolean);
    if (tier === "elite") t.lines.push("you start as an inner disciple with a signing gift");
    return t;
  }

  function tierFor(p, place) {
    const top = G.talents.best(p), r = top ? RANKS.indexOf(top.rarity) : -1;
    if (place === 1 || p.root === D.roots.length - 1 || r >= 3 || (place <= 2 && r >= 2)) return "elite";
    if (place <= 4 || r >= 1) return "fair";
    return "standard";
  }

  // place: 1 champion, 2 finalist, 3 semi-finalist, 4 won a round, 5 early exit
  // What each recruiter weighs. Weights per criterion; reasons are shown on the offer.
  const FAVOR = {
    "Golden Ledger Guild": { wealth: 2.2, talent: 0.7, stats: 1 },
    "Heavenly Sword Pavilion": { power: 1.6, strategy: 1.4, cult: 1 },
    "Hundred Beasts Valley": { talent: 1.4, strategy: 1.2 },
    "Verdant Pill Pavilion": { stats: 1.5, cult: 1, wealth: 0.8 },
    "Azure Cloud Sect": { cult: 1.3, karma: 1.5 },
    "Blood Moon Sect": { power: 1.4, ruthless: 1.6 },
    "Shadow Lotus Cult": { strategy: 1.5, ruthless: 1.3 }
  };
  function scout(p, name, place) {
    const f = FAVOR[name] || {}, w = k => f[k] || 1, why = [], C = G.cond;
    let s = 0;
    const add = (v, k, txt) => { if (v > 0.01) { s += v * w(k); if (v * w(k) > 0.08) why.push(txt); } };
    const arts = G.paths.count(p);
    add(p.realm * 0.08 + Math.min(3, arts) * 0.03 + (G.paths ? G.paths.count(p) * 0.1 : 0), "cult", "your cultivation");
    const bg = p.background, rich = { merchant: 0.18, noble: 0.22, sect_family: 0.22, cultivator: 0.15 }[bg] || 0;
    add(rich + Math.min(0.15, (p.gold || 0) / 3000) + Math.min(0.1, C.value(p, "wealth") * 0.0004), "wealth", "your family's wealth and connections");
    add(G.talents.score(p) * 0.08, "talent", "your talent");
    add({ 1: 0.3, 2: 0.18, 3: 0.1, 4: 0.04 }[place] || 0, "power", "your tournament placing");
    const hi = Math.min(20, Math.max(0, C.value(p, "intelligence") - 80) + Math.max(0, C.value(p, "luck") - 80)) + Math.min(12, Math.max(0, C.value(p, "looks") - 80) * 0.25 + Math.max(0, C.value(p, "charisma") - 80) * 0.25);
    add(hi * 0.012, "stats", "unusually high stats and bearing");
    add(((p.flags.giantslayer !== undefined ? 0.12 : 0) + Math.min(0.12, (p.wins || 0) * 0.015) + Math.min(0.08, C.value(p, "proficiency") * 0.0005)), "strategy", "the way you fight");
    const k = C.value(p, "karma"), ruth = C.value(p, "ruthlessness");
    const a = G.sects.def(name).alignment;
    if (a === "righteous") add(k >= 55 ? 0.1 : 0, "karma", "your good name");
    if (a === "demonic") add(k <= 40 || ruth >= 200 ? 0.12 : 0, "ruthless", "your ruthless streak");
    if (p.flags && p.flags.sectPrepGrad !== undefined) add(0.12, "cult", "your academy sect-prep honors");
    if (name === "Golden Ledger Guild" && p.flags && p.flags.merchantGuild !== undefined) add(0.14, "wealth", "your Merchant Union charter");
    if (p.flags && p.flags.imperialScholar !== undefined) add(0.12, "stats", "your Imperial Examination laurels");
    if (G.lifestyles && G.lifestyles.enabled()) {
      const ld = G.lifestyles.recruiterDelta(p, name, a);
      if (ld.delta) {
        s += ld.delta * 0.65;
        if (ld.delta > 0.03 && ld.why) why.push(ld.why);
      }
    }
    return { score: s, why };
  }

  // place: 1 champion, 2 finalist, 3 semi-finalist, 4 won a round, 5 early exit
  function makeOffers(p, place) {
    const tier = tierFor(p, place);
    let list = [];
    G.sects.names().forEach(name => {
      const au = G.sects.audition(p, name), sc = scout(p, name, place);
      const c = au.chance * 0.55 + sc.score;
      if (U.chance(U.clamp(c * 0.8, 0.02, 0.95))) list.push({ sect: name, tier, terms: termsFor(name, tier), reasons: sc.why.slice(0, 3), score: c });
    });
    list = list.sort((a, b) => b.score - a.score + (U.random() - 0.5) * 0.2).slice(0, 4);
    p.offers = list;
    if (!list.length) { G.state.addLog("No recruiter approaches you. The tournament was a good day out, nothing more.", "dim"); return; }
    G.state.addLog(list.length + " recruiter" + (list.length > 1 ? "s" : "") + " ask to speak with you.", "event");
    p.pending = PENDING;
  }

  function accept(p, i) {
    const o = p.offers && p.offers[i];
    if (!o) return;
    G.sects.join(p, o.sect);
    const t = o.terms;
    p.contract = { sect: o.sect, tier: o.tier, until: p.age + t.years, dues: t.dues, stipendMult: t.stipendMult, tax: t.tax, leaveHp: t.leaveHp, lines: t.lines };
    if (o.tier === "elite") { p.sectRank = 1; p.merit = G.sects.current(p).ranks[1].merit; G.items.add && G.items.add(p, "healing_pill", 2); p.qi += 40; p.gold += 60; }
    p.offers = null; p.pending = null;
    G.state.addLog("You sign with the " + o.sect + " (" + o.tier + " contract): " + t.lines.join("; ") + ".", o.tier === "elite" ? "good" : "event");
  }

  function decline(p) {
    p.offers = null; p.pending = null;
    p.flags.declinedOffers = p.age;
    G.state.addLog("You thank the recruiters and walk away a free person.", "dim");
  }

  // Yearly: dues, blood oath, expiry.
  function yearly(p) {
    const c = p.contract;
    if (!c) return;
    if (!p.sect || p.sect !== c.sect) { p.contract = null; return; }
    if (c.until && p.age >= c.until) { p.contract = null; G.state.addLog("Your contract with the " + c.sect + " has run out. You stay by choice now, and may negotiate new terms.", "good"); openWindow(p, "expiry"); return; }
    if (c.dues && p.gold > 0) { const d = Math.max(1, Math.round(p.gold * c.dues)); p.gold -= d; G.state.addLog("The sect collects its dues: " + d + " gold.", "dim"); }
    if (c.tax) { const thp = Math.max(1, Math.round(c.tax * G.stats.hpScale(p))); p.stats.health = Math.max(1, p.stats.health - thp); G.state.addLog("The oath tugs at your blood.", "bad", "Hearts -" + G.stats.fmt(thp)); }
  }

  /* ---------- renegotiation ---------- */
  // A window opens when you are promoted or your contract runs out. One concession per window.
  function openWindow(p, why) { p.negotiate = { age: p.age, why }; }

  function negotiateChance(p) {
    const V = G.cond.value, r = G.sects.rank(p), c = p.contract;
    let ch = 0.4 + r * 0.06 + G.talents.score(p) * 0.04 + Math.min(0.25, V(p, "intelligence") * 0.002 + V(p, "luck") * 0.001 + V(p, "charisma") * 0.0005 + V(p, "influence") * 0.0004) + (p.stats.karma >= 60 ? 0.05 : 0) - (p.dutyMiss || 0) * 0.15;
    if (c && c.tier === "elite") ch += 0.1;
    if (G.sects.def(p.sect).alignment === "demonic") ch -= 0.08;
    return U.clamp(ch, 0.1, 0.9);
  }

  function negotiateOptions(p) {
    if (!p.sect || !p.negotiate) return [];
    const c = p.contract, out = [];
    if (!c || c.stipendMult < 2) out.push({ id: "pay", label: "Ask for better pay", desc: "Stipend +25%" });
    if (c && c.dues > 0) out.push({ id: "dues", label: "Ask to lower the dues", desc: "Dues halved" });
    if (c && c.until && c.until > p.age) out.push({ id: "term", label: "Ask to shorten the binding term", desc: "3 years off" + (G.sects.rank(p) >= 3 ? ", or free you entirely" : "") });
    if (c && c.tax) out.push({ id: "oath", label: "Ask to loosen the blood oath", desc: "No more yearly health drain" });
    out.push({ id: "gift", label: "Ask for a patron's gift", desc: "Gold and pills in proportion to your rank" });
    return out;
  }

  function negotiate(p, id) {
    const opt = negotiateOptions(p).find(o => o.id === id);
    if (!opt) return false;
    p.negotiate = null;
    if (!U.chance(negotiateChance(p))) {
      p.merit = Math.max(0, p.merit - 20);
      G.state.addLog("The elders hear you out, and refuse. You are reminded of your place.", "bad", "Merit -20");
      return true;
    }
    if (!p.contract) p.contract = { sect: p.sect, tier: "negotiated", until: 0, dues: 0, stipendMult: 1, tax: 0, leaveHp: 0, lines: [] };
    const c = p.contract;
    if (id === "pay") c.stipendMult = Math.min(2, Math.round((c.stipendMult + 0.25) * 100) / 100);
    else if (id === "dues") c.dues = Math.round(c.dues * 50) / 100;
    else if (id === "term") { c.until = G.sects.rank(p) >= 3 && U.chance(0.4) ? p.age : c.until - 3; }
    else if (id === "oath") c.tax = 0;
    else if (id === "gift") { const r = G.sects.rank(p); p.gold += 60 + r * 80; G.items.add(p, "healing_pill", 2); if (r >= 2) G.items.add(p, "breakthrough_pill", 1); }
    c.tier = c.tier === "elite" ? "elite" : "negotiated";
    c.lines = [c.until ? "bound until age " + c.until : "free to leave at any time", c.dues ? Math.round(c.dues * 100) + "% dues" : "", c.stipendMult !== 1 ? "stipend x" + c.stipendMult : "", c.tax ? "oath drains " + c.tax + " health a year" : ""].filter(Boolean);
    G.state.addLog("The elders agree: " + opt.desc.toLowerCase() + ". Your contract is improved.", "good");
    return true;
  }

  // Called when leaving a sect: breaking a binding contract hurts.
  function breakContract(p) {
    const c = p.contract;
    if (!c) return;
    if (c.until && p.age < c.until && c.leaveHp) {
      p.stats.health = Math.max(1, p.stats.health - c.leaveHp);
      p.flags.hunted = p.age;
      G.state.addLog("Breaking your contract with the " + c.sect + " is not forgiven. Hunters will follow.", "bad", "Health -" + c.leaveHp);
    }
    p.contract = null;
  }

  /* ---------- the bracket ---------- */
  // p.tourney = { total (3-5 rounds), round, used: [cast roles already fought] }. Scenes are events named
  // tf_<role>_a / tf_<role>_b (a fight against that cast member), ti_* (interludes) and tourney_end1-5.
  const NONFINAL = ["bully", "rich", "friend", "crush"];
  const hasEvent = id => D.events.some(e => e.id === id);
  function step(p, what) {
    const t = p.tourney = p.tourney || { total: 3, round: 0, used: [] };
    if (what === "start") { p.tourney = { total: U.rand(3, 5), round: 0, used: [] }; return; }
    if (what === "draw") {
      t.round++;
      let role = "genius";
      if (t.round < t.total) { const pool = NONFINAL.filter(r => !t.used.includes(r)); role = U.pick(pool.length ? pool : NONFINAL); }
      t.used.push(role); p.castFoe = role;
      const ids = ["a", "b"].map(v => "tf_" + role + "_" + v).filter(hasEvent);
      p.queued = U.pick(ids);
      return;
    }
    if (what === "win") {
      if (t.round >= t.total) { p.queued = "tourney_end1"; return; }
      const pool = D.events.filter(e => e.id.indexOf("ti_") === 0).map(e => e.id);
      p.queued = t.round === t.total - 1 ? "tourney_eve2" : (pool.length ? U.pick(pool) : null);
      if (!p.queued) step(p, "draw");
      return;
    }
    if (what === "lose") {
      p.queued = t.round >= t.total ? "tourney_end2" : t.round === t.total - 1 ? "tourney_end3" : t.round <= 1 ? "tourney_end5" : "tourney_end4";
    }
  }

  G.tournament = { step, openWindow, negotiateChance, negotiateOptions, negotiate, PENDING, due, makeOffers, scout, accept, decline, yearly, breakContract, tierFor, termsFor };
})();
