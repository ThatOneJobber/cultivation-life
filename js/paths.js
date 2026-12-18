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
  const ensure = p => { if (!p.customPaths) p.customPaths = {}; if (!Array.isArray(p.paths)) { p.paths = []; if (p.rankV === undefined && !p.tech) p.rankV = 22; } if (!Array.isArray(p.ethos)) p.ethos = []; if (typeof p.pathsEver !== "number") p.pathsEver = p.paths.length; if (!p.gluttony) p.gluttony = { power: 0, intelligence: 0, luck: 0, count: 0 }; if (!Array.isArray(p.tamedBeasts)) p.tamedBeasts = []; if (!p.imperialArmory) p.imperialArmory = { drawn: null }; if (!Array.isArray(p.manualQueue)) p.manualQueue = []; };
  const freshLife = p => { p.rankV = 22; };
  const held = p => { ensure(p); return p.paths; };
  const has = (p, id) => held(p).some(e => e.id === id || e.origin === id);
  const tierOf = (p, id) => { const e = held(p).find(x => x.id === id || x.origin === id); return e ? e.tier : 0; };
  const count = p => held(p).length;
  const realCount = p => held(p).filter(e => !e.devoured).length; // devoured manuals do not take up the 3-manual cap
  const canTake = p => realCount(p) < cfg().maxPaths && p.pathsEver < cfg().maxPaths;
  const hasMethod = p => count(p) > 0;
  const isSuppressed = (p, e) => !!(p.prohibitActive && has(p, "prohibition_land") && e && e.id !== "prohibition_land" && e.origin !== "prohibition_land");
  const isPowerSuppressed = p => !!(p.prohibitActive && has(p, "prohibition_land"));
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
    const pool = all().filter(d => !d.special && (d.kind === "base" || (d.kind === "method" && !(spec && spec.noMethod))) && d.grade >= lo && d.grade <= hi && (!spec || !spec.type || d.type === spec.type) && (!spec || !spec.method || d.kind === "method") && !whyNot(p, d.id) && !(d.kind === "method" && d.talent && !G.talents.has(p, d.talent)));
    if (!pool.length) return null;
    const w = pool.map(d => (d.talent ? 4 : 1));
    let r = U.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i].id; }
    return pool[pool.length - 1].id;
  }

  /* ---------- modifiers and battle skills ---------- */
  const ARMORY = [
    { id: "halberd", name: "Imperial Dragon Halberd", rank: 1, mods: { power: 16 }, fx: ["pierce"], desc: "Heavy halberd drawn from spatial storage (+16 power, pierces guard)." },
    { id: "spear", name: "Sky-Cleaving Spear", rank: 1, mods: { power: 14, luck: 2 }, fx: ["keen"], desc: "Swift imperial spear (+14 power, +2 luck, high crit)." },
    { id: "aegis", name: "Bronze Mandate Shield", rank: 1, mods: { guard: 0.1 }, fx: ["stoneskin"], desc: "Dynastic bronze shield (+10% guard)." },
    { id: "scroll", name: "Nine-Seal Spell Scroll", rank: 3, mods: { intelligence: 6, qiMult: 0.06 }, fx: ["silence"], desc: "Spatial spell scroll (+6 intelligence, +6% qi)." },
    { id: "decree", name: "Sovereign's Decree Blade", rank: 3, mods: { power: 24 }, fx: ["sunder"], desc: "An emperor's broadsword (+24 power, shatters guard)." },
    { id: "bow", name: "Dynastic Lightning Bow", rank: 5, mods: { power: 30, luck: 3 }, fx: ["flurry"], desc: "Multi-bolt spatial bow (+30 power, +3 luck)." },
    { id: "splitter", name: "Emperor's Star-Splitter", rank: 7, mods: { power: 42, intelligence: 4 }, fx: ["pierce", "execute"], desc: "Peerless imperial relic (+42 power, +4 intelligence)." }
  ];
  const armoryUnlocked = p => { const r = tierOf(p, "imperial_hegemony"); return r ? ARMORY.filter(a => r >= a.rank) : []; };
  const drawnArmory = p => {
    if (!has(p, "imperial_hegemony") || isPowerSuppressed(p)) return null;
    ensure(p);
    const list = armoryUnlocked(p);
    if (!list.length) return null;
    return list.find(a => a.id === p.imperialArmory.drawn) || list[0];
  };
  function drawArmory(p, id) {
    const item = armoryUnlocked(p).find(a => a.id === id);
    if (!item) return false;
    ensure(p);
    p.imperialArmory.drawn = item.id;
    return true;
  }

  // Every manual deepens through nine ranks; a manual tied to an element is stronger for a matching root.
  function tierMult(p, e, d) {
    let m = cfg().tierMult[e.tier - 1];
    if (d && d.element) m *= G.data.roots[p.root].name === d.element ? cfg().affinity.match : cfg().affinity.mismatch;
    return m;
  }
  function mod(p, key) {
    let sum = 0;
    held(p).forEach(e => {
      if (isSuppressed(p, e)) return;
      const d = def(e.id);
      if (!d) return;
      if (d.mods && d.mods[key]) sum += d.mods[key] * tierMult(p, e, d);
      e.picks.forEach(sid => { const s = skill(sid); if (s && s.mods && s.mods[key]) sum += s.mods[key]; });
    });
    if (!isPowerSuppressed(p)) {
      if (has(p, "power_of_gluttony") && p.gluttony && p.gluttony[key]) sum += p.gluttony[key];
      const arm = drawnArmory(p);
      if (arm && arm.mods && arm.mods[key]) sum += arm.mods[key];
      if (has(p, "beast_tamer") && p.tamedBeasts && p.tamedBeasts.length) {
        const bm = G.lifestyles ? 1 + G.lifestyles.special(p, "beastPower") : 1;
        if (key === "power") sum += Math.round(p.tamedBeasts.reduce((s, b) => s + 2 + b.realm * 2, 0) * bm);
        if (key === "luck") sum += Math.min(8, p.tamedBeasts.length);
      }
    }
    return sum;
  }

  // Chosen skills that can be used in a fight, as technique-like definitions.
  function battleDefs(p) {
    const out = [];
    held(p).forEach(e => {
      if (isSuppressed(p, e)) return;
      const d = def(e.id);
      if (isMethod(d) && d.type) out.push({ def: d, scale: tierMult(p, e, d) });
      e.picks.forEach(sid => { const s = skill(sid); if (s && s.type) out.push({ def: { id: s.id, name: s.name, manualName: d ? d.name : "", type: s.type, sub: s.sub, fx: s.fx, rank: s.tier, grade: Math.min(6, (d ? d.grade : 2) + Math.floor(s.tier / 5)), mods: s.mods }, scale: cfg().tierMult[e.tier - 1] * 0.7 + 0.3 }); });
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
    p.stats.health = G.stats.clampStat(p, "health", p.stats.health + 10 * G.stats.hpScale(p));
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
    const statBonus = Math.min(0.42, V(p, "intelligence") * c.intelligence + V(p, "luck") * c.luck + V(p, "mind") * 0.0006 + V(p, "steel") * 0.0006);
    return U.clamp(c.base - c.perTier * (tier - 1) + statBonus + V(p, "health") * c.health + G.items.mod(p, "safety"), 0.12, 0.97);
  }

  function tribulation(p, e, rank) {
    const tier = trialAt(rank) + 1, d = def(e.id), c = cfg().trial;
    if (U.chance(trialChance(p, tier))) return true;
    const baseHp = U.rand(c.failHealth[Math.min(tier - 2, c.failHealth.length - 1)] - 4, c.failHealth[Math.min(tier - 2, c.failHealth.length - 1)] + 6);
    const hp = Math.max(1, Math.round(baseHp * G.stats.hpScale(p)));
    p.stats.health = p.stats.health - hp;
    e.years = Math.max(0, e.years - c.failYears);
    G.state.addLog("The " + d.trial.name + " breaks over you. " + d.trial.text + " You fail to pass it.", "bad", "Hearts -" + G.stats.fmt(hp) + ", set back " + c.failYears + " years");
    if (p.stats.health <= 0) p.deathCause = "Killed by the " + d.trial.name;
    else if (U.chance(0.35)) G.status.add(p, tier >= 4 ? "heart_demon" : "qi_deviation");
    return false;
  }

  // Once a year: practice, tier changes, drift in personality, karma.
  function yearly(p, secluded) {
    held(p).forEach(e => {
      const d = def(e.id);
      if (!d) return;
      e.years += (cfg().yearsPerYear * (secluded ? 2 : 1) + (p.meditated ? 1 : 0)) * (G.lifestyles ? G.lifestyles.masteryMult(p) : 1);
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
      if (d.karma && p.age % 2 === 0) p.stats.karma = G.stats.clampStat(p, "karma", p.stats.karma + d.karma);
      if (d.ethos === "ruthless" && p.age % 3 === 0) p.stats.ruthlessness = G.stats.clampStat(p, "ruthlessness", p.stats.ruthlessness + 1.5);
      else if (d.ethos === "subtle" && p.age % 3 === 0) p.stats.river = G.stats.clampStat(p, "river", p.stats.river + 1.5);
    });
    if (held(p).length && p.stats) p.stats.proficiency = G.stats.clampStat(p, "proficiency", p.stats.proficiency + 0.6 + (p.meditated ? 0.6 : 0));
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
      const hp = Math.max(1, Math.round(U.rand(15, 28) * G.stats.hpScale(p)));
      p.stats.health -= hp;
      G.state.addLog("The two manuals fight inside you and refuse to merge.", "bad", "Hearts -" + G.stats.fmt(hp) + ", lost some practice");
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
    return U.random() < d.chosen.chance + Math.min(0.35, G.cond.value(p, "luck") * 0.002);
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
    const ok = learn(p, o.id);
    if (ok && o.secret) p.flags.secret = p.age;
    if (ok && o.born) p.bornArt = true;
    return ok ? def(o.id) : null;
  }

  // Queue a manual offer so the player always chooses whether to accept or refuse before taking a permanent slot.
  function queueOffer(p, id, source, meta) {
    ensure(p);
    const d = def(id);
    if (!d || whyNot(p, id)) return false;
    if (p.manualQueue.some(o => o.id === id) || (p.manualOffer && p.manualOffer.some(o => o.id === id))) return false;
    p.manualQueue.push(Object.assign({ id, source: source || "A cultivation manual is offered to you." }, meta || {}));
    return true;
  }

  function nextOffer(p) {
    ensure(p);
    if (!p.alive || p.pending || p.battle || p.raid || !p.manualQueue.length) return false;
    while (p.manualQueue.length) {
      const o = p.manualQueue.shift();
      if (o.id && whyNot(p, o.id)) continue;
      p.manualOffer = [o];
      p.pending = "__manuals__";
      return true;
    }
    return false;
  }

  // A cultivator NPC's method: a random learnable one fit for their realm.
  const npcMethods = realm => {
    const top = Math.min(4, 1 + Math.floor(realm / 2) + (realm ? 1 : 0)), pool = all().filter(d => d.kind === "method" && d.grade <= top && !d.chosen && !d.talent), out = [];
    for (let i = 0; i < (realm >= 3 ? 3 : realm >= 1 ? 2 : 1) && pool.length; i++) { const d = U.pick(pool); if (!out.includes(d.id)) out.push(d.id); }
    return out;
  };
  const price = d => d.price || 0;
  const methods = () => all().filter(d => d.kind === "method");

  /* ---------- special manual mechanics ---------- */
  // Power of Gluttony: devour a slain enemy's manual (even beyond the 3-manual cap) and part of their stats.
  function devour(p, foeDef, foeRealm) {
    ensure(p);
    if (!has(p, "power_of_gluttony") || isPowerSuppressed(p)) return null;
    const rank = tierOf(p, "power_of_gluttony");
    const gainPow = Math.max(1, Math.round((1 + foeRealm * 0.8) * (0.8 + rank * 0.1)));
    const gainInt = foeRealm >= 2 ? 1 : 0;
    const gainLuck = foeRealm >= 4 ? 1 : 0;
    p.gluttony.power = Math.min(240, (p.gluttony.power || 0) + gainPow);
    p.gluttony.intelligence = Math.min(80, (p.gluttony.intelligence || 0) + gainInt);
    p.gluttony.luck = Math.min(60, (p.gluttony.luck || 0) + gainLuck);
    p.gluttony.count = (p.gluttony.count || 0) + 1;
    p.stats.body = G.stats.clampStat(p, "body", (p.stats.body || 40) + 1.5 + foeRealm * 0.6);
    p.stats.ruthlessness = G.stats.clampStat(p, "ruthlessness", (p.stats.ruthlessness || 25) + 4);
    let ateManual = null;
    const methods = (foeDef && foeDef.methods) || [];
    const cand = methods.filter(id => def(id) && !has(p, id));
    if (cand.length) {
      const mid = U.pick(cand);
      const entry = { id: mid, origin: mid, years: 0, tier: 1, picks: [], pending: [], devoured: true };
      p.paths.push(entry);
      settle(p, entry);
      ateManual = def(mid).name;
    }
    const parts = ["Power +" + gainPow];
    if (gainInt) parts.push("Intelligence +" + gainInt);
    if (gainLuck) parts.push("Luck +" + gainLuck);
    if (ateManual) parts.push("Devoured manual: " + ateManual);
    G.state.addLog("The Power of Gluttony swallows the fallen foe's essence.", "good", parts.join(", "));
    return { gainPow, gainInt, gainLuck, ateManual };
  }

  function toggleProhibit(p) {
    if (!has(p, "prohibition_land")) return false;
    p.prohibitActive = !p.prohibitActive;
    G.state.addLog(p.prohibitActive ? "You invoke Prohibition Land: every other cultivation manual falls silent inside your domain." : "You lift Prohibition Land. Your other manuals stir once more.", "event");
    return true;
  }

  function prohibitPurge(p) {
    ensure(p);
    if (tierOf(p, "prohibition_land") < 9) return false;
    const hadDevoured = p.paths.some(e => e.devoured);
    p.paths = p.paths.filter(e => !e.devoured);
    p.gluttony = { power: 0, intelligence: 0, luck: 0, count: 0 };
    p.prohibitActive = true;
    G.state.addLog("Final Stage — Absolute Prohibition! All devoured manuals and stolen stats are wiped away, leaving only raw body and intellect." + (hadDevoured ? "" : " (All foreign manual powers stripped.)"), "event");
    return true;
  }

  const maxBeasts = p => (has(p, "beast_tamer") ? 2 + tierOf(p, "beast_tamer") : 0);
  function canContractBeast(p, foeDef, foeRealm) {
    ensure(p);
    if (!has(p, "beast_tamer") || isPowerSuppressed(p)) return { ok: false, reason: "" };
    if (!foeDef || foeDef.kind === "human") return { ok: false, reason: "" };
    if (p.tamedBeasts.length >= maxBeasts(p)) return { ok: false, reason: "Your beast contract limit (" + maxBeasts(p) + ") is full." };
    const tb = G.lifestyles ? G.lifestyles.tameBonus(p) : 0;
    const myPow = Math.round((G.items.mod(p, "power") + p.realm * 10) * (1 + tb));
    const foePow = (foeDef.power || 0) + foeRealm * 10;
    if (myPow > foePow) return { ok: true, reason: "It submits to your superior power." };
    if (G.talents.has(p, "beast_whisperer") || G.talents.has(p, "dragon_blood")) return { ok: true, reason: "Your inborn bloodline and talent intrigue the beast." };
    if (G.cond.value(p, "luck") >= 65 || tierOf(p, "beast_tamer") >= 4) return { ok: true, reason: "The monster recognizes a true Beast Tamer." };
    return { ok: false, reason: foeDef.name + " refuses to submit to someone weaker." };
  }
  function contractBeast(p, foeDef, foeRealm) {
    ensure(p);
    const b = {
      id: foeDef.id,
      name: foeDef.name,
      kind: foeDef.kind,
      realm: foeRealm,
      power: foeDef.power || 0,
      hp: foeDef.hp || 1,
      dmg: foeDef.dmg || 1,
      moves: (foeDef.moves || []).slice(0, 2),
      methods: (foeDef.methods || []).slice(0, 1)
    };
    p.tamedBeasts.push(b);
    G.state.addLog("You bind " + b.name + " (" + G.data.realms[foeRealm].name + ") with Beast Tamer and bring it into the overworld as your soldier!", "good");
    return b;
  }
  function releaseBeast(p, idx) {
    ensure(p);
    const removed = p.tamedBeasts.splice(idx, 1)[0];
    if (removed) G.state.addLog("You release " + removed.name + " from its beast contract.", "dim");
  }

  G.paths = { canTake, migrate, settle, registerCustom, makeCommon, designCommon, sectOffers, takeOffer, queueOffer, nextOffer, npcMethods, chosenBy, gradeName, typeName, isMethod, hasMethod, masters, realCount, price, methods, tierMult, all, def, skill, ensure, held, has, tierOf, count, maxTier, tierName, ethosOf, ethos, options, whyNot, learn, randomPath, mod, battleDefs, picksNeeded, pickedAt, pick, autoPick, yearly, trialChance, nextTrial, trialAt, mergeOptions, mergeChance, merge, isSuppressed, isPowerSuppressed, devour, toggleProhibit, prohibitPurge, ARMORY, armoryUnlocked, drawnArmory, drawArmory, maxBeasts, canContractBeast, contractBeast, releaseBeast };
})();
