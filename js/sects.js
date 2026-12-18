/* Sects: membership, ranks, merit, stipends and promotion rules. No DOM access.
   Sect definitions live in data/sects.json, missions in data/missions.json.

   A character has:
     p.sect      name of the sect, or null
     p.sectRank  index into the sect's ranks (0 = lowest)
     p.merit     merit earned with the sect (spent on nothing, only measures standing)
     p.board     { age, ids } the mission board offered this year
*/
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;

  let cache = null;
  function map() {
    if (!cache || cache.src !== G.data.sects) {
      cache = { src: G.data.sects, map: {} };
      (G.data.sects || []).forEach(s => (cache.map[s.name] = s));
    }
    return cache.map;
  }
  const def = name => (name && map()[name]) || null;
  const all = () => G.data.sects || [];
  const names = () => all().map(s => s.name);

  const current = p => def(p.sect);
  const rank = p => (current(p) ? p.sectRank || 0 : 0);
  const rankDef = p => { const s = current(p); return s ? s.ranks[rank(p)] : null; };
  const rankName = p => { const r = rankDef(p); return r ? r.name : null; };
  const nextRank = p => { const s = current(p); return s && s.ranks[rank(p) + 1] || null; };

  // The sect's elders offer to write you a personal manual. It counts toward your cap, so you may decline.
  function offerGift(p) {
    if (!p.sectGift || p.queued || p.pending) return;
    p.sectGift = false; p.queued = "sect_manual_offer";
  }

  // Joining (or switching) always starts at the bottom.
  function join(p, name) {
    p.sect = name; p.sectRank = 0; p.merit = 0; p.board = null; p.contract = null; p.negotiate = null;
    if (G.chronicle) G.chronicle.recordMilestone("join", p);
    if (!p.flags.personalManual) { p.flags.personalManual = p.age; p.sectGift = true; offerGift(p); }
    if (G.people) G.people.sectRoster(p);
  }
  function leave(p) {
    if (p.estate && (p.estate.land || p.estate.disciples)) { G.state.addLog("Your sect holdings and disciples are no longer yours.", "bad"); p.estate = { land: 0, disciples: 0 }; }
    if (G.tournament) G.tournament.breakContract(p);
    if (G.people) G.people.clearRoster(p);
    p.sect = null; p.sectRank = 0; p.merit = 0; p.board = null;
  }

  // The recruiter's judgement: chance of being accepted, and why. Righteous sects want a clean name,
  // demonic ones a ruthless one; everyone likes talent, learning and a method of cultivation.
  function audition(p, name) {
    const a = G.data.balance.sect.audition, s = def(name), C = G.cond, why = [];
    let c = a.base + (G.data.roots[p.root].mult - 1) * a.root + Math.min(0.35, C.value(p, "intelligence") * a.intelligence + C.value(p, "luck") * a.luck + C.value(p, "charisma") * 0.0006 + C.value(p, "looks") * 0.0004);
    const arts = Math.min(3, G.paths.count(p));
    c += arts * a.art + p.realm * a.realm;
    if (!G.paths.hasMethod(p)) { c -= 0.15; why.push("no manual of cultivation"); }
    const k = C.value(p, "karma");
    if (s.alignment === "righteous") { if (k >= 50) c += a.aligned; else { c += a.misaligned; why.push("a stained reputation"); } }
    else if (s.alignment === "demonic") { if (k <= 45) c += a.aligned; else { c += a.misaligned / 2; why.push("a soft heart"); } }
    if (p.flags && (p.flags.sectPrepGrad !== undefined || (p.school && p.school.track === "sect"))) c += 0.12;
    if (name === "Golden Ledger Guild" && p.flags && (p.flags.merchantGuild !== undefined || (p.school && p.school.track === "merchant"))) c += 0.14;
    if (s.alignment === "righteous" && p.flags && p.flags.imperialScholar !== undefined) c += 0.1;
    if (G.lifestyles && G.lifestyles.enabled()) {
      const ld = G.lifestyles.recruiterDelta(p, name, s.alignment);
      c += ld.delta;
      if (ld.why && ld.delta < -0.02) why.push(ld.why);
    }
    if (p.flags["rejected_" + name] !== undefined && p.age - p.flags["rejected_" + name] < a.retryYears) { c -= 0.25; why.push("a recent refusal"); }
    return { chance: U.clamp(c, a.min, a.max), why };
  }

  // Bonuses from the current rank, using the same keys as equipment (see items.js).
  function mod(p, key) {
    const r = rankDef(p);
    return r && r.mods && r.mods[key] || 0;
  }

  const stipend = p => { const r = rankDef(p); return r ? Math.round((r.stipend || 0) * (p.contract ? p.contract.stipendMult : 1)) : 0; };

  // What is needed for the next promotion: { next, meritOk, realmOk, ready }
  function promotion(p) {
    const next = nextRank(p);
    if (!next) return null;
    const meritOk = (p.merit || 0) >= next.merit, realmOk = p.realm >= next.minRealm;
    return { next, meritOk, realmOk, ready: meritOk && realmOk };
  }

  // Chance of passing the promotion trial.
  function trialChance(p) {
    const t = G.data.balance.sect.trial, C = G.cond;
    const c = t.base + Math.min(0.4, C.value(p, "intelligence") * t.intelligence + C.value(p, "luck") * t.luck + C.value(p, "steel") * 0.0005 + C.value(p, "proficiency") * 0.0005) + C.value(p, "power") * t.power;
    return U.clamp(c, 0.05, 0.95);
  }

  // Missions this character could be offered right now.
  function eligibleMissions(p) {
    return (G.data.missions || []).filter(m =>
      (!m.sects || m.sects.includes(p.sect)) &&
      rank(p) >= (m.minRank || 0) && p.realm >= (m.minRealm || 0) && G.cond.testAll(p, m.if));
  }

  const missionById = id => (G.data.missions || []).find(m => m.id === id) || null;

  // The board for this age: a few weighted random missions, kept for the whole year. One is
  // compulsory (the least risky of them). Missions you took are removed from the board.
  // Higher ranks are offered more missions and are expected to do more of them.
  const missionsFor = p => Math.min(6, G.data.balance.sect.missionsPerYear + Math.floor(rank(p) / 2));
  const dutiesFor = p => Math.min(3, 1 + Math.floor(rank(p) / 3));
  function ensureBoard(p) {
    if (!p.board || p.board.age !== p.age || !p.board.done) {
      const pool = eligibleMissions(p), ids = [];
      const size = Math.min(missionsFor(p), pool.length);
      while (ids.length < size) {
        let r = U.random() * pool.reduce((s, m) => s + (m.weight || 1), 0), pick = pool[pool.length - 1];
        for (const m of pool) { r -= m.weight || 1; if (r <= 0) { pick = m; break; } }
        ids.push(pick.id);
        pool.splice(pool.indexOf(pick), 1);
      }
      const order = { low: 0, medium: 1, high: 2 };
      const duties = ids.slice().sort((a, b) => order[missionById(a).risk] - order[missionById(b).risk]).slice(0, dutiesFor(p));
      p.board = { age: p.age, ids, duty: duties[0] || null, duties, done: [] };
    }
    return p.board;
  }
  function board(p) {
    if (!current(p)) return [];
    const b = ensureBoard(p);
    return b.ids.filter(id => !b.done.includes(id)).map(missionById).filter(Boolean);
  }
  const missionsLeft = p => (current(p) ? missionsFor(p) - ensureBoard(p).done.length : 0);
  const dutiesUndone = p => { if (!current(p)) return 0; const b = ensureBoard(p); return (b.duties || (b.duty ? [b.duty] : [])).filter(id => !b.done.includes(id)).length; };
  const dutyUndone = p => dutiesUndone(p) > 0;
  const isDuty = (p, id) => { const b = current(p) && ensureBoard(p); return !!b && (b.duties || [b.duty]).includes(id); };
  const dutyId = p => (current(p) ? ensureBoard(p).duty : null);

  G.sects = { offerGift, audition, def, all, names, current, rank, rankDef, rankName, nextRank, join, leave, mod, stipend, promotion, trialChance, eligibleMissions, missionById, board, missionsLeft, missionsFor, dutiesFor, dutiesUndone, dutyUndone, isDuty, dutyId };
})();
