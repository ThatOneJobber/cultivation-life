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
  function makeOffers(p, place) {
    const tier = tierFor(p, place), bonus = { 1: 0.4, 2: 0.25, 3: 0.12, 4: 0.05, 5: 0 }[place] + G.talents.score(p) * 0.06;
    let list = [];
    G.sects.names().forEach(name => {
      const c = G.sects.audition(p, name).chance + bonus;
      if (U.chance(U.clamp(c * 0.8, 0.02, 0.95))) list.push({ sect: name, tier, terms: termsFor(name, tier) });
    });
    list = list.sort(() => U.random() - 0.5).slice(0, 4);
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
    if (c.until && p.age >= c.until) { p.contract = null; G.state.addLog("Your contract with the " + c.sect + " has run out. You stay by choice now.", "good"); return; }
    if (c.dues && p.gold > 0) { const d = Math.max(1, Math.round(p.gold * c.dues)); p.gold -= d; G.state.addLog("The sect collects its dues: " + d + " gold.", "dim"); }
    if (c.tax) { p.stats.health = Math.max(1, p.stats.health - c.tax); G.state.addLog("The oath tugs at your blood.", "bad", "Health -" + c.tax); }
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

  G.tournament = { PENDING, due, makeOffers, accept, decline, yearly, breakContract, tierFor, termsFor };
})();
