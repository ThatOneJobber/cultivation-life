#!/usr/bin/env node
/* Balance tester: plays many lives with a simple bot using the real game engine,
   then prints statistics so you can see how a change affects the game.

   Usage:  node tools/simulate.js [lives=500] [--seed=N] [--no-items] [--no-techniques] [--meditate=0..1]
                                  [--grant=art_id,art_id] [--missions=0..1] [--heirs] [--path=good|evil|neutral] [--vow=good|evil|neutral] [--karma-band=good|evil|neutral] [--grant-node=id] [--karma-tree] [--set=path=value ...]
                                  [--lifestyle=id [--tier=1..3]] [--history]
           --missions is the share of years a sect member spends on missions (default 0.5); 0 means no sect actions
           --meditate is the share of years the bot meditates (1 = every year, like a dedicated player)
           --lifestyle=id holds every life at that lifestyle (tier --tier, default 3) from age 16, to test one lifestyle on its own
           --history prints shared-world ledger totals, recent event mix and sect relation counts
   (Run `node tools/build.js` first if you changed anything in data/.)

   The bot picks event choices at random (so it is a "careless" player), but sensibly
   uses items: it equips gear, heals when hurt, and sometimes shops. Results with a
   careful human player will be better than the bot's. Compare runs with the same seed. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2);
const lives = parseInt(args.find(a => /^\d+$/.test(a)), 10) || 500;
const seedArg = args.find(a => a.startsWith("--seed="));
const seed = seedArg ? parseInt(seedArg.slice(7), 10) : 1;
const useItems = !args.includes("--no-items");
const medArg = args.find(a => a.startsWith("--meditate="));
const missArg = args.find(a => a.startsWith("--missions="));
const actArg = process.argv.find(a => a.startsWith("--activities="));
const actRate = actArg ? parseFloat(actArg.slice(13)) : 0;
const missionRate = missArg ? parseFloat(missArg.slice(11)) : 0.5;
const meditateRate = medArg ? parseFloat(medArg.slice(11)) : 1; // share of years the bot meditates
const vowArg = (args.find(a => a.startsWith("--vow=")) || "").slice(6) || null;
const karmaBandArg = (args.find(a => a.startsWith("--karma-band=")) || "").slice(13) || null;
if (karmaBandArg && !["good", "evil", "neutral"].includes(karmaBandArg)) { console.error("Unknown karma band: " + karmaBandArg); process.exit(2); }
const grantNodeArg = (args.find(a => a.startsWith("--grant-node=")) || "").slice(13) || null;
const karmaTreeMode = args.includes("--karma-tree");

const ctx = vm.createContext({ console, Math });
vm.runInContext("globalThis.Game = {}", ctx);
for (const f of ["data/bundle.js", "js/util.js", "js/items.js", "js/sects.js", "js/family.js", "js/characters.js", "js/people.js", "js/chronicle.js", "js/activities.js", "js/talents.js", "js/paths.js", "js/status.js", "js/strategies.js", "js/raids.js", "js/quests.js", "js/tournament.js", "js/school.js", "js/karma.js", "js/achievements.js", "js/stats.js", "js/lifestyles.js", "js/soularts.js", "js/conditions.js", "js/state.js", "js/engine.js", "js/battle.js"]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
}
const G = ctx.Game, X = ctx.Game.sects, S = G.state, E = G.engine, C = G.cond, U = G.util, D = G.data, I = G.items;
const useTech = !args.includes("--no-techniques");

// Try numbers without editing files:  --set=balance.breakthrough.base=0.3 --set=realms.2.life=40
for (const arg of args.filter(x => x.startsWith("--set="))) {
  const [pathStr, valStr] = arg.slice(6).split("=");
  const keys = pathStr.split(".");
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], D);
  target[last] = Number(valStr);
  console.log("override: " + pathStr + " = " + valStr);
}

// Seeded random numbers so two runs with the same seed are comparable.
let a = seed >>> 0;
U.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Rough value of an art for the bot: how much it is worth to a careful player.
function manageArts(p) {
  // buy a method when rich enough (sometimes)
  if (!p.pending && U.chance(0.3)) {
    const options = G.paths.methods().filter(d => E.canBuyPath(p, d.id));
    if (options.length) E.buyPath(options[U.rand(0, options.length - 1)].id);
  }
}

function manageItems(p) {
  if (useTech) manageArts(p);
  // equip anything that fits an empty slot, preferring pricier/rarer gear
  for (const d of I.all()) if (d.type === "equipment" && I.count(p, d.id) && !p.equip[d.slot]) E.equipItem(d.id);
  // upgrade weapons/armor/talismans by simple rule: higher total of mods wins
  for (const d of I.all()) {
    if (d.type !== "equipment" || !I.count(p, d.id)) continue;
    const cur = p.equip[d.slot] && I.def(p.equip[d.slot]);
    const score = x => Object.values(x.mods).reduce((s, v) => s + (v < 1 ? v * 100 : v), 0);
    if (cur && score(d) > score(cur)) E.equipItem(d.id);
  }
  if (G.stats.hpPct(p) < 40 && I.count(p, "healing_pill")) E.useItem("healing_pill");
  if (I.count(p, "qi_pill") && p.qi < 30) E.useItem("qi_pill");
  if (I.count(p, "clarity_pill")) E.useItem("clarity_pill");
  if (I.count(p, "longevity_pill") && p.age > p.lifespan * 0.7) E.useItem("longevity_pill");
  // shopping: when rich, buy something affordable at random
  if (!p.pending && p.gold >= 90 && U.chance(0.4)) {
    const options = I.all().filter(d => E.canBuy(p, d));
    if (options.length) E.buyItem(options[U.rand(0, options.length - 1)].id);
  }
}

const bandEnd = {};
const famStats = { n: 0, partner: 0, kids: 0, withKids: 0, gen: {} }, famAsc = {};
const missionCount = {}, sectStats = {}, goldAtEnd = [];
const DEEP = 6; // "deep" cultivation for the stats below: Void Refinement or beyond (the old Immortal Ascension)
const battleStats = { n: 0 };
const firstArt = {};
const artStats = { n: 0, born: 0, ever: 0, cult: 0, deep: 0 };
const eventCount = {}, causes = {}, realmHist = D.realms.map(() => 0);
const storyletPoolCount = {}, storyletEventCount = {}, storyletSalience = {}, storyletPoolsActive = {}, storyletCandidateCount = {};
let seenStoryletSerial = 0;
let ascended = 0, ageSum = 0, eventSum = 0, healthDeaths = 0, oldAgeDeaths = 0;
const ageByCause = {}, killer = {}, youngDeaths = { n: 0 };
const lsTierAtDeath = [0, 0, 0, 0];
const lsFirstAge = { 1: [], 2: [], 3: [] };
const lsMainAtDeath = {};

// --grant=art_id,art_id gives every life those arts at birth (to test how strong an art is on its own)
const grantArg = args.find(a => a.startsWith("--grant="));
const grant = grantArg ? grantArg.slice(8).split(",") : [];
// --path=good|evil|neutral: everyone owns every karma upgrade of the trunk and that path (to test the path's strength)
const pathArg = args.find(a => a.startsWith("--path="));
if (pathArg) { const path = pathArg.slice(7); G.karma.nodes().forEach(n => { if (n.branch === "trunk" || n.branch === path) S.meta.upgrades[n.id] = true; }); }
const vowTest = vowArg || (pathArg ? pathArg.slice(7) : null);
if (vowTest) {
  if (!G.karma.vowId(vowTest)) { console.error("Unknown vow: " + vowTest); process.exit(2); }
  S.meta.upgrades[G.karma.vowId(vowTest)] = true;
}
if (grantNodeArg) {
  const node = G.karma.def(grantNodeArg);
  if (!node) { console.error("Unknown karma node: " + grantNodeArg); process.exit(2); }
  let pending = [node.id];
  while (pending.length) {
    const id = pending.pop(), d = G.karma.def(id);
    if (!d || S.meta.upgrades[id]) continue;
    S.meta.upgrades[id] = true;
    (d.requires || []).forEach(x => pending.push(x));
  }
  if (!vowTest && node.branch !== "trunk") S.meta.upgrades[G.karma.vowId(node.branch)] = true;
}
const karmaTreeFinishLives = [];
const karmaPurchaseLives = [];
function buyAffordableKarma() {
  if (!karmaTreeMode) return;
  for (const n of G.karma.nodes()) if (!G.karma.blocked(S.meta, n.id)) {
    if (G.karma.buy(n.id)) karmaPurchaseLives.push(S.meta.lives);
    break;
  }
  if (G.karma.treeComplete(S.meta) && !karmaTreeFinishLives.length) karmaTreeFinishLives.push(S.meta.lives);
}
// --lifestyle=id [--tier=1..3]: hold every life at that lifestyle from age 16 (no random numbers are used)
const lsForceArg = args.find(a => a.startsWith("--lifestyle="));
const lsForce = lsForceArg ? lsForceArg.slice(12) : null;
const lsTierArg = args.find(a => a.startsWith("--tier="));
const lsForceTier = Math.max(1, Math.min(3, lsTierArg ? parseInt(lsTierArg.slice(7), 10) || 3 : 3));
if (lsForce && !(G.lifestyles && G.lifestyles.def(lsForce))) { console.error("Unknown lifestyle: " + lsForce); process.exit(2); }
function holdLifestyle(p) {
  if (!lsForce || p.age < 16) return;
  const th = (D.balance.lifestyle.thresholds && D.balance.lifestyle.thresholds[lsForceTier]) || 20;
  if (!p.lifestyle || typeof p.lifestyle !== "object") p.lifestyle = { lean: {}, main: null, tier: 0, shifts: [], defCount: 0, lastAge: p.age, firstAge: {} };
  const st = p.lifestyle; st.lean = st.lean || {};
  if ((st.lean[lsForce] || 0) < th + 1) st.lean[lsForce] = th + 1;
  st.main = lsForce; if ((st.tier || 0) < lsForceTier) st.tier = lsForceTier;
}
// Soul arts bot: lays eggs when it can, sometimes rides a host, and counts what happened (see js/soularts.js)
const soulStats = { regress: 0, rebirth: 0, body: 0, host: 0, rebuilt: 0, eggLost: 0, snatchOffers: 0 };
function soulBot(p) {
  const SA = G.soulArts;
  if (!SA || !SA.enabled()) return;
  if (SA.rank(p, "millennium_life") && !p.pending) {
    const sites = D.balance.soulArts.eggs.sites.slice().reverse();
    for (const s of sites) if (!SA.eggIssue(p, s.id) && p.gold >= 400 + SA.eggCost(p) + s.gold) { E.eggCreate(s.id); break; }
  }
  if (SA.canHost(p) && p.realm >= 1 && U.chance(0.04)) { const c = SA.hostCandidates(p); if (c.length) E.hostEnter(U.pick(c).id); }
}
if (args.includes("--manual")) S.forceManual = 1; // every life is born with a manual (to test balance for lives that cultivate)
const heirMode = args.includes("--heirs"); // each life continues as the most talented child, when there is one
function startLife() {
  const prev = S.p;
  let selectedVow = vowTest;
  if (!selectedVow && karmaTreeMode) {
    const known = G.karma.vows(S.meta);
    if (known.length) selectedVow = known[(S.meta.lives || 0) % known.length];
  }
  if (heirMode && prev && prev.children && prev.children.length) {
    const child = prev.children.slice().sort((a, b) => b.talent - a.talent)[0];
    S.newLife({ child, legacy: G.family.legacy(prev) }, null, selectedVow);
  } else S.newLife(null, null, selectedVow);
  for (const id of grant) G.paths.learn(S.p, id); }

const pathStats = { n: 0, tier: 0, evolved: 0, ids: {} };
const raidStats = { n: 0, out: 0, clear: 0 };
const offerStats = { n: 0, signed: 0 };
startLife();
for (let l = 0; l < lives; l++) {
  let guard = 0, lastAction = "";
  while (S.p.alive && guard++ < 5000) {
    const p = S.p;
    if (args.includes("--storylets")) {
      const pick = E.storyletStats();
      if (pick && pick.serial !== seenStoryletSerial) {
        seenStoryletSerial = pick.serial;
        storyletPoolCount[pick.pool] = (storyletPoolCount[pick.pool] || 0) + 1;
        storyletEventCount[pick.event] = (storyletEventCount[pick.event] || 0) + 1;
        (pick.candidates || []).forEach(id => { storyletCandidateCount[id] = (storyletCandidateCount[id] || 0) + 1; });
        storyletSalience[pick.salience] = (storyletSalience[pick.salience] || 0) + 1;
        storyletPoolsActive[pick.activePools] = (storyletPoolsActive[pick.activePools] || 0) + 1;
      }
    }
    if (karmaBandArg === "good") p.stats.karma = D.karma.bands.good + 10;
    else if (karmaBandArg === "evil") p.stats.karma = D.karma.bands.evil - 10;
    else if (karmaBandArg === "neutral") p.stats.karma = Math.round((D.karma.bands.good + D.karma.bands.evil) / 2);
    holdLifestyle(p);
    G.paths.autoPick(p);
    if (useItems) manageItems(p);
    if (!S.p.alive) break;
    if (p.battle) { battleStats.n++; G.battle.auto(p); }
    else if (p.pending === G.tournament.PENDING) { offerStats.n++; if (U.chance(0.6)) { offerStats.signed++; E.acceptOffer(U.rand(0, p.offers.length - 1)); } else E.declineOffers(); }
    else if (p.pending === "__manuals__") { if (U.chance(0.8)) E.takeManual(U.rand(0, p.manualOffer.length - 1)); else E.declineManuals(); }
    else if (p.pending === "__tame__") { if (U.chance(0.7)) E.tameAccept(); else E.tameDecline(); }
    else if (p.pending === "__snatch__") { soulStats.snatchOffers++; if (U.chance(0.7)) E.snatchAccept(); else E.snatchDecline(); }
    else if (p.pending === "__hosted__") { const hs = G.soulArts.hostStatus(p); if (hs.ready || hs.h.years >= 25) E.hostDrop(); else E.hostSpectate(); }
    else if (p.pending === "__illusion__") { E.solveIllusion(U.pick(["root", "karma", "gold"])); }
    else if (p.pending === G.raids.PENDING) { raidStats.n++; const hp = G.stats.hpPct(p); if (hp < 45 || (p.raid.floor >= 1 && U.chance(0.2))) { E.raidRetreat(); raidStats.out++; } else E.raidPress(); if (!p.raid && p.alive && p.flags.raided === p.age) raidStats.clear++; }
    else if (p.pending) {
      eventCount[p.pending] = (eventCount[p.pending] || 0) + 1;
      const ev = E.eventById(p.pending);
      const ok = ev.choices.map((c, i) => i).filter(i => C.testAll(p, ev.choices[i].if));
      lastAction = "event: " + p.pending;
      const hadArt = (p.pathsEver > 0 || G.paths.count(p) > 0);
      E.choose(ok[U.rand(0, ok.length - 1)]);
      if (p.battle) { battleStats.n++; G.battle.auto(p); }
      if (!hadArt && (p.pathsEver > 0 || G.paths.count(p) > 0)) firstArt[ev.id] = (firstArt[ev.id] || 0) + 1;
    } else if (E.isBreakthroughReady(p) && !E.breakthroughIsRisky(p)) { lastAction = "failed breakthrough"; E.breakthrough(); }
    else {
      soulBot(p);
      // a careful-ish player only meditates while healthy, and rests (ages up) before risky breakthroughs
      if (!p.meditated && p.age >= 3 && G.stats.hpPct(p) > 50 && U.chance(meditateRate)) { lastAction = "meditation"; E.meditate(); }
      if (S.p.alive && p.sect && missionRate > 0 && G.stats.hpPct(p) > 50 && X.promotion(p) && X.promotion(p).ready) { lastAction = "promotion trial"; E.promotionTrial(); }
      else if (S.p.alive && actRate > 0 && G.stats.hpPct(p) > 50 && G.activities.budget(p) > 0 && U.chance(actRate)) {
        const ok = G.activities.groups(p).reduce((r, g) => r.concat(g.items.filter(i => i.ok)), []);
        if (ok.length) { const a = ok[U.rand(0, ok.length - 1)].a; lastAction = "activity: " + a.id; E.activity(a.id); } else E.ageUp();
      }
      else if (S.p.alive && p.sect && missionRate > 0 && G.stats.hpPct(p) > 50 && X.missionsLeft(p) > 0 && U.chance(missionRate)) {
        const b = X.board(p), duty = b.find(m => m.id === X.dutyId(p));
        if (b.length) { const m = duty || b[U.rand(0, b.length - 1)]; lastAction = "mission: " + m.id; missionCount[m.id] = (missionCount[m.id] || 0) + 1; E.doMission(m.id); }
        else E.ageUp();
      }
      else if (S.p.alive) { lastAction = "aging"; (U.chance(0.3) && E.canSeclude(S.p) ? E.seclude(10) : E.ageUp()); }
    }
  }
  const p = S.p;
  if (p.deathCause === "Succumbed to wounds and exhaustion") killer[lastAction] = (killer[lastAction] || 0) + 1;
  if (!(p.highest >= DEEP) && p.age < 25) youngDeaths.n++;
  realmHist[p.highest]++;
    if (G.paths.held(p).some(e => G.paths.def(e.id).kind !== "method" && G.paths.def(e.id).kind !== "common")) { pathStats.n++; pathStats.tier += G.paths.maxTier(p); if (G.paths.held(p).some(e => ["evolved", "hybrid"].includes(G.paths.def(e.id).kind))) pathStats.evolved++; pathStats.ids[G.paths.held(p).map(e => e.id).join("+")] = 1 + (pathStats.ids[G.paths.held(p).map(e => e.id).join("+")] || 0); }
    { const had = (p.pathsEver > 0 || G.paths.count(p) > 0); artStats.n++; if (p.bornArt) artStats.born++; if (had) { artStats.ever++; if (p.highest >= DEEP) artStats.deep++; if (p.highest >= 1) artStats.cult++; } }
  { const bnd = G.karma.band(p); bandEnd[bnd] = (bandEnd[bnd] || 0) + 1; }
  famStats.n++; if (p.partner || p.flags.widowed) famStats.partner++; famStats.kids += p.children.length; if (p.children.length) famStats.withKids++;
  famStats.gen[p.generation] = (famStats.gen[p.generation] || 0) + 1;
  { const k = p.children.length ? "has children" : p.partner || p.flags.widowed ? "partner, no children" : "alone"; (famAsc[k] = famAsc[k] || [0, 0]); famAsc[k][0]++; if (p.highest >= DEEP) famAsc[k][1]++; }
  { const k = p.sect || "(no sect)", st = (sectStats[k] = sectStats[k] || { n: 0, asc: 0, rank: [0, 0, 0, 0, 0, 0, 0, 0] }); st.n++; if (p.highest >= DEEP) st.asc++; st.rank[p.sectRank || 0]++; }
  if (p.highest >= DEEP) ascended++;
  if (G.lifestyles && G.lifestyles.enabled()) {
    const lst = p.lifestyle || {};
    const dt = lst.tier || 0;
    lsTierAtDeath[dt] = (lsTierAtDeath[dt] || 0) + 1;
    const dm = lst.main && dt >= 1 ? lst.main : "(unformed)";
    lsMainAtDeath[dm] = (lsMainAtDeath[dm] || 0) + 1;
    [1, 2, 3].forEach(t => { if (lst.firstAge && lst.firstAge[t] !== undefined) lsFirstAge[t].push(lst.firstAge[t]); });
  }
  p.log.forEach(e => { const t = e.text || ""; if (t.indexOf("⏪") === 0) soulStats.regress++; else if (t.indexOf("🥚") === 0) soulStats.rebirth++; else if (t.indexOf("🎭") === 0) soulStats.body++; else if (t.indexOf("👁 You let go") === 0) soulStats.host++; else if (t.indexOf("🧬") === 0) soulStats.rebuilt++; else if (t.indexOf("A soul-egg hidden") === 0) soulStats.eggLost++; });
  ageSum += p.age; eventSum += p.eventCount;
  const cause = p.deathCause;
  causes[cause] = (causes[cause] || 0) + 1;
  (ageByCause[cause] = ageByCause[cause] || []).push(p.age);
  buyAffordableKarma();
  startLife();
}

const pct = n => ((n / lives) * 100).toFixed(1) + "%";
const avg = arr => (arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(0);
console.log("\nSimulated " + lives + " lives (seed " + seed + ", " + (useItems ? "bot uses items" : "items ignored") + ")\n");
console.log("Average age at death : " + (ageSum / lives).toFixed(1));
console.log("Average events/life  : " + (eventSum / lives).toFixed(1));
console.log("Reached realm "+DEEP+"+     : " + ascended + " (" + pct(ascended) + ")");
console.log("Lives with a cultivation path: " + pct(pathStats.n) + " (avg top tier " + (pathStats.n ? (pathStats.tier / pathStats.n).toFixed(1) : 0) + ", evolved/hybrid " + pathStats.evolved + ")");
console.log("Born with a manual: " + pct(artStats.born) + ". Had a manual at death: " + pct(artStats.ever) + ". Reached Qi Condensation+: " + pct(artStats.cult) + ". Realm " + DEEP + "+ among lives with a manual: " + (artStats.ever ? (artStats.deep / artStats.ever * 100).toFixed(1) : 0) + "%");
if (args.includes("--showevents")) console.log("Event counts: " + Object.entries(eventCount).filter(([k]) => /^(find_|m_|library|hermit|wandering|ancient|thunder|phoenix|sword_tomb|legend|scripture|stranger2|masterlegacy)/.test(k)).map(([k, v]) => k + " " + v).join(", "));
if (args.includes("--storylets")) {
  const neverPicked = D.events.filter(e => storyletCandidateCount[e.id] && !storyletEventCount[e.id]).sort((a,b) => storyletCandidateCount[b.id] - storyletCandidateCount[a.id]);
  const neverEligible = D.events.filter(e => !storyletCandidateCount[e.id]).length;
  console.log("Storylet picks: " + Object.entries(storyletPoolCount).sort((a,b) => b[1]-a[1]).map(([k,v]) => k + " " + v).join(", "));
  console.log("Eligible pool-count samples: " + Object.entries(storyletPoolsActive).sort((a,b) => Number(a[0])-Number(b[0])).map(([k,v]) => k + " pools " + v).join(", "));
  console.log("Selected salience: " + Object.entries(storyletSalience).sort((a,b) => Number(a[0])-Number(b[0])).map(([k,v]) => k + "=" + v).join(", "));
  console.log("Eligible but never selected: " + neverPicked.length + "; most often eligible: " + neverPicked.slice(0, 12).map(e => e.id + " (" + storyletCandidateCount[e.id] + ")").join(", ") + "; never eligible: " + neverEligible);
}
if (args.includes("--history")) {
  const h = S.meta.history;
  if (h) {
    const counts = {};
    h.ledger.forEach(e => { counts[e.type] = (counts[e.type] || 0) + 1; });
    const relations = { neutral: 0, accord: 0, rivalry: 0 };
    Object.values(h.relations).forEach(r => { relations[r.status] = (relations[r.status] || 0) + 1; });
    console.log("Shared history: year " + h.year + ", " + (h.nextId - 1) + " entries generated, " + h.ledger.length + " retained (limit " + D.chronicle.history.config.ledgerLimit + ")");
    console.log("Recent history entries: " + Object.entries(counts).sort((a,b) => b[1]-a[1]).map(([k,v]) => k + " " + v).join(", "));
    console.log("Sect relations: " + Object.entries(relations).map(([k,v]) => k + " " + v).join(", "));
  } else console.log("Shared history: not initialized");
}
if (soulStats.regress + soulStats.rebirth + soulStats.body + soulStats.host + soulStats.snatchOffers + soulStats.eggLost) console.log("Soul arts: regressions " + soulStats.regress + ", rebirths " + soulStats.rebirth + ", bodies taken " + soulStats.body + " (offers " + soulStats.snatchOffers + "), hosts ridden " + soulStats.host + " (rebuilt " + soulStats.rebuilt + "), eggs lost " + soulStats.eggLost);
console.log("Battles fought: " + battleStats.n + " (" + (battleStats.n / lives).toFixed(2) + " per life)");
console.log("First manual came from: " + Object.entries(firstArt).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + " " + v).join(", "));
console.log("\nHighest realm reached:");
D.realms.forEach((r, i) => console.log("  " + r.name.padEnd(26) + String(realmHist[i]).padStart(5) + "  " + pct(realmHist[i])));
console.log("\nCauses of death (average age):");
Object.entries(causes).sort((x, y) => y[1] - x[1]).forEach(([c, n]) => console.log("  " + c.padEnd(40) + String(n).padStart(5) + "  " + pct(n).padStart(6) + "   age " + avg(ageByCause[c])));
console.log("\nDied before age 25   : " + youngDeaths.n + " (" + pct(youngDeaths.n) + ")");
console.log("Health deaths, by the last thing that happened:");
Object.entries(killer).sort((x, y) => y[1] - x[1]).slice(0, 8).forEach(([k, n]) => console.log("  " + k.padEnd(34) + String(n).padStart(5)));
const never = D.events.filter(e => !eventCount[e.id]).map(e => e.id);
console.log("\nEvents seen: " + (D.events.length - never.length) + "/" + D.events.length + (never.length ? "  (never seen: " + never.join(", ") + ")" : ""));
const sorted = Object.entries(eventCount).sort((x, y) => x[1] - y[1]);
console.log("Rarest 3 : " + sorted.slice(0, 3).map(([k, v]) => k + " (" + v + ")").join(", "));
console.log("Commonest 3: " + sorted.slice(-3).reverse().map(([k, v]) => k + " (" + v + ")").join(", "));

console.log("\nBy sect (end of life):");
Object.entries(sectStats).sort((x, y) => y[1].n - x[1].n).forEach(([k, st]) =>
  console.log("  " + k.padEnd(24) + String(st.n).padStart(5) + "  " + pct(st.n).padStart(6) + "   realm "+DEEP+"+ " + (st.asc / st.n * 100).toFixed(1).padStart(5) + "%" + (k === "(no sect)" ? "" : "   final ranks " + st.rank.join("/"))));
const mTotal = Object.values(missionCount).reduce((a, b) => a + b, 0);
if (mTotal) console.log("Missions taken: " + mTotal + " (" + (mTotal / lives).toFixed(1) + "/life). Least taken: " + Object.entries(missionCount).sort((x, y) => x[1] - y[1]).slice(0, 3).map(([k, v]) => k + " (" + v + ")").join(", "));
console.log("Raid floors played: " + raidStats.n + ", retreats " + raidStats.out + ", clears " + raidStats.clear + ".");
console.log("Tournament offers answered: " + offerStats.n + ", contracts signed: " + offerStats.signed);

console.log("\nFamily: " + (famStats.partner / lives * 100).toFixed(1) + "% had a partner, " + (famStats.withKids / lives * 100).toFixed(1) + "% had children (" + (famStats.kids / lives).toFixed(2) + " per life)." +
  Object.entries(famAsc).map(([k, v]) => "\n  " + k.padEnd(22) + String(v[0]).padStart(5) + "   realm "+DEEP+"+ " + (v[1] / v[0] * 100).toFixed(1) + "%").join(""));
if (heirMode) console.log("Generations: " + Object.keys(famStats.gen).sort((a, b) => a - b).map(g => "gen " + g + ": " + famStats.gen[g]).join(", "));

{
  const m = S.meta, all = G.achievements.all(), got = all.filter(a => m.achievements[a.id]);
  console.log("Achievements unlocked: " + got.length + "/" + all.length + (got.length < all.length ? ". Never: " + all.filter(a => !m.achievements[a.id]).map(a => a.id).join(", ") : ""));
}
console.log("Karma at death: " + ["good", "neutral", "evil"].map(k => k + " " + ((bandEnd[k] || 0) / lives * 100).toFixed(0) + "%").join(", "));
if (karmaTreeMode) console.log("Karma tree: " + (karmaTreeFinishLives.length ? "completed after life " + karmaTreeFinishLives[0] : "not completed") + "; " + G.karma.ownedNodes(S.meta).length + "/" + G.karma.nodes().length + " nodes owned; " + G.karma.available(S.meta) + " spendable karma; purchase lives " + karmaPurchaseLives.join(", ") + ".");
if (G.lifestyles && G.lifestyles.enabled()) {
  const bucket = arr => {
    const b = { "<=15": 0, "16-24": 0, "25-34": 0, "35-49": 0, "50+": 0 };
    arr.forEach(a => { b[a <= 15 ? "<=15" : a <= 24 ? "16-24" : a <= 34 ? "25-34" : a <= 49 ? "35-49" : "50+"]++; });
    return Object.entries(b).map(([k, v]) => k + ":" + v).join(" ");
  };
  console.log("\nLifestyle tier at death: " + [0, 1, 2, 3].map(t => "T" + t + " " + lsTierAtDeath[t] + " (" + pct(lsTierAtDeath[t]) + ")").join(", "));
  [1, 2, 3].forEach(t => {
    const arr = lsFirstAge[t];
    console.log("  First Tier " + t + " reached: " + arr.length + "/" + lives + " (" + pct(arr.length) + ")" + (arr.length ? " avg age " + avg(arr) + " [" + bucket(arr) + "]" : ""));
  });
  console.log("Lifestyle identities at death: " + Object.entries(lsMainAtDeath).sort((x, y) => y[1] - x[1]).map(([k, n]) => k + ":" + n).join(", "));
}
