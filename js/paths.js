/* Cultivation paths: the great manuals (Vampirism, Sword King, Corpse King...). No DOM access.
   Definitions: data/paths.json. A character may take up at most config.maxPaths paths in a whole life.
     p.paths      [{ id, origin, years, tier, picks: [skillIds], pending: [tiers waiting for a skill choice] }]
     p.pathsEver  how many paths this life has taken up (the cap counts these)
     p.ethos      personality traits gained from paths, testable as "ethos:ruthless"
   Each year of practice raises "years"; years and realm together decide the tier. Reaching a new tier
   (from tier 2 on) means surviving the path's tribulation, then choosing skills from that tier's list.
   Choose the right skills at tier 2 and 3 and the path evolves in secret into a higher grade.
   Two paths both at tier 3+ can be merged into a hybrid by someone clever enough. */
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
      all().forEach(d => { idx.paths[d.id] = d; d.skills.forEach(s => { idx.skills[s.id] = s; s.path = d.id; }); });
    }
    return idx;
  }
  const def = id => index().paths[id] || null;
  const skill = id => index().skills[id] || null;
  const ensure = p => { if (!Array.isArray(p.paths)) p.paths = []; if (!Array.isArray(p.ethos)) p.ethos = []; if (typeof p.pathsEver !== "number") p.pathsEver = p.paths.length; };
  const held = p => { ensure(p); return p.paths; };
  const has = (p, id) => held(p).some(e => e.id === id || e.origin === id);
  const count = p => held(p).length;
  const maxTier = p => held(p).reduce((m, e) => Math.max(m, e.tier), 0);
  const tierName = t => cfg().tierNames[t - 1];

  function ethosOf(p) {
    const out = [];
    held(p).forEach(e => { const d = def(e.id); if (d && !out.includes(d.ethos)) out.push(d.ethos); });
    return out;
  }
  const ethos = (p, name) => ethosOf(p).includes(name);

  // Skills offered at a tier for an entry: the base path supplies the tiers before an evolved or hybrid path begins.
  function options(e, tier) {
    const d = def(e.id);
    if (d.tierStart && tier < d.tierStart) { const base = def(e.origin); return base ? base.skills.filter(s => s.tier === tier) : []; }
    return d.skills.filter(s => s.tier === tier);
  }

  // Can this person take up the path? Returns "" when yes, else the reason.
  function whyNot(p, id) {
    const d = def(id);
    if (!d || d.kind !== "base") return "That manual cannot be learned directly.";
    if (has(p, id)) return "You already follow this path.";
    if (count(p) >= cfg().maxPaths || p.pathsEver >= cfg().maxPaths) return "You have already taken up as many cultivation methods as one life allows (" + cfg().maxPaths + ").";
    if (d.talent && !G.talents.has(p, d.talent)) return "This path only accepts those born with " + G.talents.def(d.talent).name + ".";
    return "";
  }

  function learn(p, id) {
    ensure(p);
    if (whyNot(p, id)) return false;
    p.paths.push({ id, origin: id, years: 0, tier: 1, picks: [], pending: [1] });
    p.pathsEver++;
    refreshEthos(p);
    return true;
  }

  function refreshEthos(p) {
    const list = ethosOf(p), eth = DATA().ethos;
    list.forEach(k => { if (!p.ethos.includes(k)) { p.ethos.push(k); G.state.addLog("Your path begins to change you. " + eth[k].name + ": " + eth[k].desc, "event"); } });
  }

  // A random learnable path; paths that suit a talent are four times as likely.
  function randomPath(p, spec) {
    const lo = spec && spec.grade ? spec.grade[0] : 2, hi = spec && spec.grade ? spec.grade[1] : 5;
    const pool = all().filter(d => d.kind === "base" && d.grade >= lo && d.grade <= hi && !whyNot(p, d.id));
    if (!pool.length) return null;
    const w = pool.map(d => (d.talent ? 4 : 1));
    let r = U.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i].id; }
    return pool[pool.length - 1].id;
  }

  /* ---------- modifiers and battle skills ---------- */
  function mod(p, key) {
    let sum = 0;
    held(p).forEach(e => {
      const d = def(e.id);
      if (!d) return;
      if (d.mods && d.mods[key]) sum += d.mods[key] * cfg().tierMult[e.tier - 1];
      e.picks.forEach(sid => { const s = skill(sid); if (s && s.mods && s.mods[key]) sum += s.mods[key]; });
    });
    return sum;
  }

  // Chosen skills that can be used in a fight, as technique-like definitions.
  function battleDefs(p) {
    const out = [];
    held(p).forEach(e => {
      const d = def(e.id);
      e.picks.forEach(sid => { const s = skill(sid); if (s && s.type) out.push({ def: { id: s.id, name: s.name, type: s.type, sub: s.sub, grade: Math.min(6, (d ? d.grade : 2) + Math.floor(s.tier / 3)), mods: s.mods }, scale: cfg().tierMult[e.tier - 1] * 0.7 + 0.3 }); });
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
    G.state.addLog("You choose the skill " + s.name + " (" + def(e.id).name + ").", "good", s.desc);
    if (pickedAt(e, t) >= picksNeeded(t)) { e.pending.shift(); afterTier(p, e, t); }
    return true;
  }

  function autoPick(p) {
    held(p).forEach((e, i) => { let g = 0; while (e.pending.length && g++ < 10) { const t = e.pending[0], o = options(e, t).filter(s => !e.picks.includes(s.id)); if (!o.length) { e.pending.shift(); continue; } pick(p, i, U.pick(o).id); } });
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
    for (let i = 1; i < cfg().tierYears.length; i++) if (e.years >= cfg().tierYears[i] && p.realm >= cfg().tierRealm[i]) t = i + 1;
    return t;
  }

  // Chance of surviving the tribulation for a tier.
  function trialChance(p, tier) {
    const c = cfg().trial, V = G.cond.value;
    return U.clamp(c.base - c.perTier * (tier - 1) + V(p, "intelligence") * c.intelligence + V(p, "luck") * c.luck + V(p, "health") * c.health + G.items.mod(p, "safety"), 0.12, 0.97);
  }

  function tribulation(p, e, tier) {
    const d = def(e.id), c = cfg().trial;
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
        const next = e.tier + 1;
        if (next < 2 || tribulation(p, e, next)) {
          e.tier = next;
          const ls = cfg().lifespanPerTier[next - 1];
          p.lifespan += ls;
          if (next > 4) p.highestPath = Math.max(p.highestPath || 0, d.grade);
          G.state.addLog("Your " + d.name + " reaches the " + tierName(next) + " stage" + (ls ? ". Lifespan +" + ls : "") + ". Choose your new skills in the Arts tab.", "good");
          if (!(d.tierStart && next < d.tierStart)) e.pending.push(next);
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
      G.state.addLog("Two paths become one. You complete the " + d.name + "!", "good");
      refreshEthos(p);
    } else {
      [opt.a, opt.b].forEach(e => { e.years = Math.round(e.years * 0.8); });
      const hp = U.rand(15, 28);
      p.stats.health -= hp;
      G.state.addLog("The two paths fight inside you and refuse to merge.", "bad", "Health -" + hp + ", lost some practice");
      if (p.stats.health <= 0) p.deathCause = "Torn apart merging two cultivation paths";
    }
    return true;
  }

  G.paths = { all, def, skill, ensure, held, has, count, maxTier, tierName, ethosOf, ethos, options, whyNot, learn, randomPath, mod, battleDefs, picksNeeded, pickedAt, pick, autoPick, yearly, trialChance, mergeOptions, mergeChance, merge };
})();
