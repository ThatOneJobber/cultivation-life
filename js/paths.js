/* Cultivation manuals: the one system for everything a cultivator practises. No DOM access.
   Definitions: data/paths.json (the manuals) and data/skills.json (the skills each rank offers).
   There are two kinds: lesser manuals ("method", no tribulation, sold at the market) and great manuals
   ("base", with a tribulation at set ranks, personality, evolution and hybrids). A character may follow
   at most config.maxPaths of them in a whole life.
     p.paths      [{ id, origin, years, tier (the rank, 1-9), picks: [skillIds], pending: [ranks waiting for a skill choice] }]
     p.pathsEver  how many manuals this life has taken up (the cap counts these)
     p.ethos      personality traits gained from great manuals, testable as "ethos:ruthless"
   Each year of practice raises "years"; years and realm together decide the rank. Every rank offers a few
   skills to choose from. Great manuals need to survive a tribulation at ranks listed in config.trialRanks.
   Choose the right skills and a great manual evolves in secret into a higher grade.
   Two great manuals both at rank 5+ can be merged into a hybrid by someone clever enough. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const DATA = () => G.data.paths;
  const cfg = () => DATA().config;
  const all = () => DATA().paths;
  let idx = null;
  function index() {
    if (!idx || idx.src !== DATA()) {
      idx = { src: DATA(), paths: {}, skills: {} };
      all().forEach(d => { idx.paths[d.id] = d; (d.skills || []).forEach(s => { idx.skills[s.id] = s; s.path = d.id; }); });
    }
    return idx;
  }
  const custom = {}; // personal common methods made for one character (kept in p.customPaths)
  const def = id => custom[id] || index().paths[id] || null;
  const registerCustom = p => { Object.keys(p.customPaths || {}).forEach(id => { custom[id] = p.customPaths[id]; }); };
  const isMethod = d => d && (d.kind === "method" || d.kind === "common");
  const skill = id => index().skills[id] || null;
  const ensure = p => { if (!p.customPaths) p.customPaths = {}; if (!Array.isArray(p.paths)) { p.paths = []; if (p.rankV === undefined && !p.tech) p.rankV = 22; } if (!Array.isArray(p.ethos)) p.ethos = []; if (typeof p.pathsEver !== "number") p.pathsEver = p.paths.length; };
  const freshLife = p => { p.rankV = 22; };
  const held = p => { ensure(p); return p.paths; };
  const has = (p, id) => held(p).some(e => e.id === id || e.origin === id);
  const count = p => held(p).length;
  const realCount = p => held(p).length; // every manual counts, a sect's personal manual too
  const canTake = p => realCount(p) < cfg().maxPaths && p.pathsEver < cfg().maxPaths;
  const hasMethod = p => count(p) > 0;
  const masters = p => held(p).filter(e => e.tier >= cfg().masterRank).length;
  const maxTier = p => held(p).reduce((m, e) => Math.max(m, e.tier), 0);
  const tierName = t => cfg().tierNames[t - 1];

  function ethosOf(p) {
    const out = [];
    held(p).forEach(e => { const d = def(e.id); if (d && d.ethos && !out.includes(d.ethos)) out.push(d.ethos); });
    return out;
  }
  const ethos = (p, name) => ethosOf(p).includes(name);

  // Skills offered at a tier for an entry: the base path supplies the tiers before an evolved or hybrid path begins.
  function options(e, tier) {
    const d = def(e.id);
    if (d.tierStart && tier < d.tierStart) { const base = def(e.origin); return base ? (base.skills || []).filter(s => s.tier === tier) : []; }
    return (d.skills || []).filter(s => s.tier === tier);
  }

  // Can this person take up the path? Returns "" when yes, else the reason.
  function whyNot(p, id) {
    const d = def(id);
    if (!d || !(d.kind === "base" || d.kind === "method")) return "That manual cannot be learned directly.";
    if (has(p, id)) return "You already follow this manual.";
    if (realCount(p) >= cfg().maxPaths || p.pathsEver >= cfg().maxPaths) return "You have already taken up as many cultivation manuals as one life allows (" + cfg().maxPaths + ").";
    if (d.talent && !G.talents.has(p, d.talent)) return "This manual only accepts those born with " + G.talents.def(d.talent).name + ".";
    return "";
  }

  function learn(p, id) {
    ensure(p);
    if (whyNot(p, id)) return false;
    const d = def(id);
    p.rankV = 22;
    p.paths.push({ id, origin: id, years: 0, tier: 1, picks: [], pending: options({ id, origin: id }, 1).length ? [1] : [] });
    p.pathsEver++;
    refreshEthos(p);
    return true;
  }

  function refreshEthos(p) {
    const list = ethosOf(p), eth = DATA().ethos;
    list.forEach(k => { if (!p.ethos.includes(k)) { p.ethos.push(k); G.state.addLog("Your manual begins to change you. " + eth[k].name + ": " + eth[k].desc, "event"); } });
  }

  // A random learnable path; paths that suit a talent are four times as likely.
  function randomPath(p, spec) {
    const lo = spec && spec.grade ? spec.grade[0] : 2, hi = spec && spec.grade ? spec.grade[1] : 5;
    const pool = all().filter(d => (d.kind === "base" || (d.kind === "method" && !(spec && spec.noMethod))) && d.grade >= lo && d.grade <= hi && (!spec || !spec.type || d.type === spec.type) && (!spec || !spec.method || d.kind === "method") && !whyNot(p, d.id) && !(d.kind === "method" && d.talent && !G.talents.has(p, d.talent)));
    if (!pool.length) return null;
    const w = pool.map(d => (d.talent ? 4 : 1));
    let r = U.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i].id; }
    return pool[pool.length - 1].id;
  }

  /* ---------- modifiers and battle skills ---------- */
  // Every manual deepens through nine ranks; a manual tied to an element is stronger for a matching root.
  function tierMult(p, e, d) {
    let m = cfg().tierMult[e.tier - 1];
    if (d && d.element) m *= G.data.roots[p.root].name === d.element ? cfg().affinity.match : cfg().affinity.mismatch;
    return m;
  }
  function mod(p, key) {
    let sum = 0;
    held(p).forEach(e => {
      const d = def(e.id);
      if (!d) return;
      if (d.mods && d.mods[key]) sum += d.mods[key] * tierMult(p, e, d);
      e.picks.forEach(sid => { const s = skill(sid); if (s && s.mods && s.mods[key]) sum += s.mods[key]; });
    });
    return sum;
  }

  // Chosen skills that can be used in a fight, as technique-like definitions.
  function battleDefs(p) {
    const out = [];
    held(p).forEach(e => {
      const d = def(e.id);
      if (isMethod(d) && d.type) out.push({ def: d, scale: tierMult(p, e, d) });
      e.picks.forEach(sid => { const s = skill(sid); if (s && s.type) out.push({ def: { id: s.id, name: s.name, type: s.type, sub: s.sub, fx: s.fx, rank: s.tier, grade: Math.min(6, (d ? d.grade : 2) + Math.floor(s.tier / 5)), mods: s.mods }, scale: cfg().tierMult[e.tier - 1] * 0.7 + 0.3 }); });
    });
    return out;
  }

  /* ---------- picking skills ---------- */
  const picksNeeded = t => cfg().picks[t - 1];
  function pickedAt(e, t) { return e.picks.filter(id => (skill(id) || {}).tier === t).length; }

  function pick(p, i, skillId) {
    const e = held(p)[i];
    if (!e || !e.pending.length) return false;
    const t = e.pending[0], s = skill(skillId);
    if (!s || s.tier !== t || !options(e, t).some(o => o.id === skillId) || e.picks.includes(skillId)) return false;
    e.picks.push(skillId);
    G.state.addLog("You choose the skill " + s.name + " (" + def(e.id).name + ").", "good", G.battle.skillTip(s, def(e.id)));
    if (pickedAt(e, t) >= picksNeeded(t)) { e.pending.shift(); afterTier(p, e, t); }
    return true;
  }

  function autoPick(p) {
    held(p).forEach((e, i) => { let g = 0; while (e.pending.length && g++ < 10) { const t = e.pending[0], o = options(e, t).filter(s => !e.picks.includes(s.id)); if (!o.length) { e.pending.shift(); continue; } pick(p, i, U.pick(o).id); } });
  }

  // Works out which ranks still lack a skill choice. Lesser manuals choose for themselves.
  function settle(p, e) {
    const d = def(e.id);
    e.pending = [];
    for (let r = 1; r <= e.tier; r++) if (options(e, r).length && pickedAt(e, r) < picksNeeded(r)) e.pending.push(r);
    if (d && isMethod(d)) { const i = held(p).indexOf(e); let g = 0; while (e.pending.length && g++ < 40) { const t = e.pending[0], o = options(e, t).filter(x => !e.picks.includes(x.id)); if (!o.length) { e.pending.shift(); continue; } if (!pick(p, i, U.pick(o).id)) break; } }
  }

  // Old saves (before v0.22) had five tiers for great paths and three stages for methods.
  const OLD_RANK = [1, 3, 5, 7, 9];
  const remapSkill = id => { const m = /^(.+)_(\d)([a-d])$/.exec(id); return m ? m[1] + "_r" + OLD_RANK[Math.min(4, +m[2] - 1)] + (m[3] === "d" ? "b" : m[3]) : id; };
  function migrate(p) {
    ensure(p);
    if (p.rankV >= 22) return;
    p.paths = p.paths.filter(e => def(e.id));
    p.paths.forEach(e => {
      const d = def(e.id);
      e.picks = Array.from(new Set((e.picks || []).map(remapSkill))).filter(id => skill(id));
      if (isMethod(d)) { e.tier = 1; e.tier = targetTier(p, e); }
      else e.tier = OLD_RANK[Math.min(4, Math.max(0, e.tier - 1))];
      settle(p, e);
    });
    p.rankV = 22;
  }

  // Once a tier's skills are chosen, check whether the path quietly evolves.
  function afterTier(p, e, t) {
    const d = def(e.id);
    if (!d.evolve || t < d.evolve.tier) return;
    if (!d.evolve.needs.every(id => e.picks.includes(id))) return;
    const to = def(d.evolve.to);
    G.state.addLog("Something stirs in your " + d.name + ". It has evolved: the " + to.name + "!", "good", "Your chosen skills awakened a hidden form of the path.");
    e.id = to.id;
    p.stats.health = Math.min(100, p.stats.health + 10);
    p.lifespan += 8;
    p.highestPath = Math.max(p.highestPath || 0, to.grade);
    refreshEthos(p);
  }

  /* ---------- growing up ---------- */
  function targetTier(p, e) {
    let t = 1;
    const k = isMethod(def(e.id)) ? cfg().methodYearsMult : 1, d = def(e.id), cap = d && d.kind === "common" ? cfg().commonMaxRank : 99;
    for (let i = 1; i < cfg().tierYears.length && i < cap; i++) if (e.years >= cfg().tierYears[i] * k && p.realm >= cfg().tierRealm[i]) t = i + 1;
    return t;
  }
  const trialAt = rank => cfg().trialRanks.indexOf(rank) + 1; // 1..4, or 0 when the rank has no tribulation
  // The chance to survive the next tribulation of an entry (0 when none lies ahead).
  const nextTrial = (p, e) => { const i = trialAt(e.tier + 1); return i ? trialChance(p, i + 1) : 0; };

  // Chance of surviving the tribulation for a tier.
  function trialChance(p, tier) {
    const c = cfg().trial, V = G.cond.value;
    return U.clamp(c.base - c.perTier * (tier - 1) + V(p, "intelligence") * c.intelligence + V(p, "luck") * c.luck + V(p, "health") * c.health + G.items.mod(p, "safety"), 0.12, 0.97);
  }

  function tribulation(p, e, rank) {
    const tier = trialAt(rank) + 1, d = def(e.id), c = cfg().trial;
    if (U.chance(trialChance(p, tier))) return true;
    const hp = U.rand(c.failHealth[Math.min(tier - 2, c.failHealth.length - 1)] - 4, c.failHealth[Math.min(tier - 2, c.failHealth.length - 1)] + 6);
    p.stats.health = p.stats.health - hp;
    e.years = Math.max(0, e.years - c.failYears);
    G.state.addLog("The " + d.trial.name + " breaks over you. " + d.trial.text + " You fail to pass it.", "bad", "Health -" + hp + ", set back " + c.failYears + " years");
    if (p.stats.health <= 0) p.deathCause = "Killed by the " + d.trial.name;
    else if (U.chance(0.35)) G.status.add(p, tier >= 4 ? "heart_demon" : "qi_deviation");
    return false;
  }

  // Once a year: practice, tier changes, drift in personality, karma.
  function yearly(p, secluded) {
    held(p).forEach(e => {
      const d = def(e.id);
      if (!d) return;
      e.years += cfg().yearsPerYear * (secluded ? 2 : 1) + (p.meditated ? 1 : 0);
      const target = targetTier(p, e);
      if (target > e.tier && p.alive) {
        const next = e.tier + 1, great = !isMethod(d);
        if (!great || !trialAt(next) || tribulation(p, e, next)) {
          e.tier = next;
          const ls = great ? cfg().lifespanPerTier[next - 1] : 0;
          p.lifespan += ls;
          if (great && next >= cfg().tierNames.length) p.highestPath = Math.max(p.highestPath || 0, d.grade);
          const opts = options(e, next).length;
          G.state.addLog("Your " + d.name + " reaches the " + tierName(next) + " rank" + (ls ? ". Lifespan +" + ls : "") + (opts ? ". Choose a new skill in the Manuals tab." : "."), "good");
          if (opts) e.pending.push(next);
        }
      }
      if (d.karma && p.age % 2 === 0) p.stats.karma = U.clamp(p.stats.karma + d.karma, 0, 100);
    });
  }

  /* ---------- hybrids ---------- */
  function mergeOptions(p) {
    const h = cfg().hybrid, list = held(p).filter(e => e.tier >= h.minTier && e.years >= h.minYears && !e.pending.length);
    const out = [];
    all().filter(d => d.kind === "hybrid").forEach(d => {
      const a = list.find(e => e.origin === d.parents[0] || e.id === d.parents[0]), b = list.find(e => e.origin === d.parents[1] || e.id === d.parents[1]);
      if (a && b) out.push({ id: d.id, name: d.name, a, b, ok: G.cond.value(p, "intelligence") >= h.minIntelligence && p.realm >= 4 });
    });
    return out;
  }

  function mergeChance(p) { const h = cfg().hybrid; return U.clamp(h.chance + (G.cond.value(p, "intelligence") - h.minIntelligence) * 0.006, 0.2, 0.95); }

  function merge(p, hid) {
    const opt = mergeOptions(p).find(o => o.id === hid);
    if (!opt || !opt.ok) return false;
    const d = def(hid);
    if (U.chance(mergeChance(p))) {
      const picks = opt.a.picks.concat(opt.b.picks), years = Math.round((opt.a.years + opt.b.years) / 2), tier = Math.min(opt.a.tier, opt.b.tier);
      p.paths = p.paths.filter(e => e !== opt.a && e !== opt.b);
      p.paths.push({ id: hid, origin: hid, years, tier, picks, pending: [] });
      p.lifespan += 10;
      G.state.addLog("Two manuals become one. You complete the " + d.name + "!", "good");
      refreshEthos(p);
    } else {
      [opt.a, opt.b].forEach(e => { e.years = Math.round(e.years * 0.8); });
      const hp = U.rand(15, 28);
      p.stats.health -= hp;
      G.state.addLog("The two manuals fight inside you and refuse to merge.", "bad", "Health -" + hp + ", lost some practice");
      if (p.stats.health <= 0) p.deathCause = "Torn apart merging two cultivation manuals";
    }
    return true;
  }

  const gradeName = d => cfg().grades[d.grade - 1];
  const typeName = d => cfg().types[d.type] || "";

  // Some high-grade manuals choose their reader. Returns true when this person is accepted.
  function chosenBy(p, id) {
    const d = def(id);
    if (!d || !d.chosen) return true;
    if (!G.cond.testAll(p, d.chosen.if)) return false;
    return U.random() < d.chosen.chance + G.cond.value(p, "luck") * 0.0025;
  }

  // The common method a sect elder writes for an outer disciple: unique to this character, never counted in your limit.
  const ADJ = ["Quiet", "Wandering", "Steady", "Patchwork", "Sparrow", "Reed", "Dawn", "Mountain Stream", "Borrowed", "Humble", "Winter", "Firefly"];
  const NOUN = ["Rhyme", "Primer", "Notes", "Verses", "Sketch", "Cadence"];
  // A personal manual written for one character. Not yet taken: see adoptCommon.
  function designCommon(p) {
    const root = G.data.roots[p.root].name, id = "common_" + U.rand(1000, 99999), given = p.name.split(" ").pop();
    const extra = U.pick([["regen", [0.5, 1]], ["luck", [1, 2]], ["intelligence", [1, 2]], ["safety", [0.01, 0.02]], ["meditation", [0.05, 0.1]]]);
    const val = extra[1][0] < 1 && extra[0] !== "regen" ? Math.round((extra[1][0] + U.random() * (extra[1][1] - extra[1][0])) * 100) / 100 : Math.round(extra[1][0] + U.random() * (extra[1][1] - extra[1][0]));
    const mods = { qiMult: Math.round((0.06 + U.random() * 0.05) * 100) / 100 };
    mods[extra[0]] = val;
    return { id, name: given + "'s " + U.pick(ADJ) + " " + root + " " + U.pick(NOUN), kind: "common", grade: 1, type: "cultivation", sub: "breathing", personal: true, desc: "A common manual written by the sect's elders for you alone, fitted to your " + root.toLowerCase() + " root and temperament.", mods };
  }
  function adoptCommon(p, d) {
    ensure(p);
    p.customPaths[d.id] = d; custom[d.id] = d;
    p.rankV = 22;
    p.pathsEver++;
    p.paths.push({ id: d.id, origin: d.id, years: 0, tier: 1, picks: [], pending: [] });
    return d;
  }
  const makeCommon = p => adoptCommon(p, designCommon(p));

  // What a sect lays out for a new disciple: a personal manual or two and a few from its own library.
  // The disciple may take one (it counts toward the cap of the life) or none at all.
  function sectOffers(p) {
    const sd = G.sects.current(p), want = sd && sd.alignment === "righteous" ? ["defense", "vitality", "cultivation"] : sd && sd.alignment === "demonic" ? ["attack", "support", "cultivation"] : ["attack", "defense", "vitality", "support", "cultivation"];
    const pool = methods().filter(d => d.grade <= 2 && !d.chosen && !d.talent && !has(p, d.id) && !whyNot(p, d.id)), out = [];
    const themed = pool.filter(d => want.includes(d.type));
    for (let i = 0; i < 40 && out.length < 2 && (themed.length || pool.length); i++) { const d = U.pick(themed.length ? themed : pool); if (!out.includes(d.id)) out.push(d.id); }
    const list = out.map(id => ({ id }));
    list.unshift({ custom: designCommon(p) });
    if (U.chance(0.5)) list.push({ custom: designCommon(p) });
    return list.slice(0, 4);
  }
  function takeOffer(p, i) {
    const o = (p.manualOffer || [])[i];
    if (!o || !canTake(p)) return null;
    if (o.custom) return adoptCommon(p, o.custom);
    return learn(p, o.id) ? def(o.id) : null;
  }

  // A cultivator NPC's method: a random learnable one fit for their realm.
  const npcMethods = realm => {
    const top = Math.min(4, 1 + Math.floor(realm / 2) + (realm ? 1 : 0)), pool = all().filter(d => d.kind === "method" && d.grade <= top && !d.chosen && !d.talent), out = [];
    for (let i = 0; i < (realm >= 3 ? 3 : realm >= 1 ? 2 : 1) && pool.length; i++) { const d = U.pick(pool); if (!out.includes(d.id)) out.push(d.id); }
    return out;
  };
  const price = d => d.price || 0;
  const methods = () => all().filter(d => d.kind === "method");

  G.paths = { canTake, migrate, settle, registerCustom, makeCommon, designCommon, sectOffers, takeOffer, npcMethods, chosenBy, gradeName, typeName, isMethod, hasMethod, masters, realCount, price, methods, tierMult, all, def, skill, ensure, held, has, count, maxTier, tierName, ethosOf, ethos, options, whyNot, learn, randomPath, mod, battleDefs, picksNeeded, pickedAt, pick, autoPick, yearly, trialChance, nextTrial, trialAt, mergeOptions, mergeChance, merge };
})();
