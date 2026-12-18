/* Shared world history and the yearly chronicle. Data and note templates live in
   data/chronicle.json. No DOM access; the history ledger survives new lives. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const D = () => G.data.chronicle;
  const metaOf = m => m || G.state.meta;
  const names = () => G.sects.names();
  const pairKey = (a, b) => [a, b].sort().join("|");

  function makeWorld(legacy) {
    const w = D().world;
    const old = legacy && typeof legacy === "object" ? legacy : {};
    return {
      ruler: old.ruler || U.pick(w.rulers), place: old.place || U.pick(w.places),
      mood: old.mood || U.pick(w.moods), harvest: old.harvest || "fair", prices: old.prices || "steady"
    };
  }

  function ensure(p, metaArg) {
    const meta = metaOf(metaArg), cfg = D().history, sects = names();
    if (!meta.history || typeof meta.history !== "object" || Array.isArray(meta.history)) {
      const relations = {};
      for (let i = 0; i < sects.length; i++) for (let j = i + 1; j < sects.length; j++) relations[pairKey(sects[i], sects[j])] = { status: "neutral", changed: 0 };
      meta.history = { version: 1, year: Math.max(0, p.age || 0), world: makeWorld(p.world), sites: Object.assign({}, cfg.sectHomes), relations, ledger: [], nextId: 1 };
    }
    const h = meta.history;
    h.version = 1;
    if (!Number.isInteger(h.year) || h.year < 0) h.year = Math.max(0, p.age || 0);
    if (!h.world || typeof h.world !== "object") h.world = makeWorld(p.world);
    else h.world = makeWorld(h.world);
    h.sites = h.sites && typeof h.sites === "object" ? h.sites : Object.assign({}, cfg.sectHomes);
    Object.keys(cfg.sectHomes).forEach(s => { if (!h.sites[s] || !D().world.places.includes(h.sites[s])) h.sites[s] = cfg.sectHomes[s]; });
    h.relations = h.relations && typeof h.relations === "object" ? h.relations : {};
    for (let i = 0; i < sects.length; i++) for (let j = i + 1; j < sects.length; j++) {
      const key = pairKey(sects[i], sects[j]), r = h.relations[key];
      if (!r || !["neutral", "accord", "rivalry"].includes(r.status)) h.relations[key] = { status: "neutral", changed: 0 };
      else if (!Number.isInteger(r.changed) || r.changed < 0) r.changed = 0;
    }
    h.ledger = Array.isArray(h.ledger) ? h.ledger.filter(e => e && Number.isInteger(e.id) && Number.isInteger(e.year) && typeof e.text === "string").slice(-cfg.config.ledgerLimit) : [];
    h.nextId = Number.isInteger(h.nextId) && h.nextId > 0 ? Math.max(h.nextId, h.ledger.reduce((m, e) => Math.max(m, e.id + 1), 1)) : h.ledger.reduce((m, e) => Math.max(m, e.id + 1), 1);
    p.world = h.world; // old life-local readers still see the shared world
    if (!Array.isArray(p.chronicleSeen)) p.chronicleSeen = [];
    if (!p.rumor) p.rumor = { age: p.age || 0, cat: "world", text: "In " + h.world.place + ", lanterns sway above the market while elders murmur of " + h.world.ruler + "'s court." };
    return h.world;
  }

  function substitute(text, vars) {
    return text.replace(/\{(\w+)\}/g, (m, key) => vars[key] === undefined ? m : String(vars[key]));
  }

  function record(p, entry) {
    const h = G.state.meta.history, cfg = D().history.config;
    const e = Object.assign({ id: h.nextId++, year: h.year, category: "world", type: "world", participants: [], site: h.world.place, salience: 1, source: "world_simulation", certainty: "fact", cause: "recorded world conditions", consequences: [], unread: true }, entry);
    h.ledger.push(e);
    while (h.ledger.length > cfg.ledgerLimit) h.ledger.shift();
    return e;
  }

  function pairName(key) { const i = key.indexOf("|"); return [key.slice(0, i), key.slice(i + 1)]; }

  // Each player-year advances one shared world-year, including across heirs.
  function advance(p) {
    const w = ensure(p), h = G.state.meta.history, c = D().config.worldChange, pool = D().world;
    h.year++;
    const before = { mood: w.mood, harvest: w.harvest, prices: w.prices, ruler: w.ruler };
    if (U.chance(c.mood)) w.mood = U.pick(pool.moods);
    if (U.chance(c.harvest)) w.harvest = U.pick(pool.harvests);
    if (U.chance(c.prices) || w.harvest === "lean" && w.prices !== "high" && U.chance(0.6)) w.prices = w.harvest === "lean" ? "high" : w.harvest === "bountiful" ? "low" : U.pick(pool.prices);
    if (U.chance(0.03)) w.ruler = U.pick(pool.rulers);
    const changes = Object.keys(before).filter(k => before[k] !== w[k]).map(k => k + " changed from " + before[k] + " to " + w[k]);
    if (changes.length) record(p, { type: "world_change", category: "world", site: w.place, salience: 1, cause: "yearly world conditions shifted", consequences: changes, text: substitute(D().history.worldChangeText, { place: w.place, changes: changes.join("; "), ruler: w.ruler }) });

    const hc = D().history.config;
    if (U.chance(hc.annualEventChance)) {
      const candidates = [];
      for (const key of Object.keys(h.relations)) {
        const relation = h.relations[key];
        if (h.year - relation.changed < hc.relationCooldown) continue;
        const [left, right] = pairName(key);
        D().history.relations.forEach(ev => { if (relation.status !== ev.status) candidates.push({ key, relation, left, right, ev, weight: ev.weight }); });
      }
      if (candidates.length) {
        let roll = U.random() * candidates.reduce((sum, e) => sum + e.weight, 0), pick = candidates[0];
        for (const e of candidates) { roll -= e.weight; if (roll <= 0) { pick = e; break; } }
        const { key, relation, left, right, ev } = pick;
        relation.status = ev.status; relation.changed = h.year;
        const leftSite = h.sites[left] || w.place, rightSite = h.sites[right] || w.place;
        const site = U.pick([leftSite, rightSite]);
        record(p, { type: ev.id, category: "sect", participants: [left, right], site, salience: 3, cause: ev.cause, consequences: [substitute(ev.consequence, { left, right })], text: substitute(ev.text, { left, right, site }) });
      }
    }
  }

  function npcFor(p, rel) { const l = G.people.list(p).filter(n => n.rel === rel); return l.length ? U.pick(l) : null; }

  function fits(p, t) {
    const w = ensure(p), c = t.when || {};
    const inSchool = !!(G.school && G.school.isActive(p));
    if (t.minAge !== undefined && p.age < t.minAge) return false;
    if (t.maxAge !== undefined && p.age > t.maxAge) return false;
    if (t.minRealm !== undefined && p.realm < t.minRealm) return false;
    if (t.maxRealm !== undefined && p.realm > t.maxRealm) return false;
    if (c.mood && w.mood !== c.mood) return false;
    if (c.harvest && w.harvest !== c.harvest) return false;
    if (c.prices && w.prices !== c.prices) return false;
    if (c.sect !== undefined && !!p.sect !== c.sect) return false;
    if (c.school !== undefined && inSchool !== c.school) return false;
    if (c.club !== undefined && !!(p.school && p.school.club) !== c.club) return false;
    if (c.rel && !npcFor(p, c.rel)) return false;
    return true;
  }

  function fill(p, t) {
    const w = ensure(p), pools = D().pools;
    let npc = null;
    if (t.when && t.when.rel) npc = npcFor(p, t.when.rel);
    const others = G.sects.names().filter(n => n !== p.sect);
    const peers = p.school && Array.isArray(p.school.peers) && p.school.peers.length ? p.school.peers : null;
    const peer = peers ? U.pick(peers).name : "a classmate";
    const staff = p.school && Array.isArray(p.school.staff) ? p.school.staff : [];
    const prin = staff.find(s => s.role === "principal");
    const clubName = p.school && p.school.club ? p.school.club.name : "the after-hours club";
    const acad = p.school && p.school.name ? p.school.name : "the local academy";
    return t.text
      .replace(/\{pool:(\w+)\}/g, (m, k) => (pools[k] ? U.pick(pools[k]) : k))
      .replace(/\{ruler\}/g, w.ruler).replace(/\{place\}/g, w.place)
      .replace(/\{sect\}/g, p.sect || "a distant sect").replace(/\{othersect\}/g, U.pick(others))
      .replace(/\{peer\}/g, peer).replace(/\{club\}/g, clubName)
      .replace(/\{principal\}/g, prin ? prin.name : "the Headmaster").replace(/\{academy\}/g, acad)
      .replace(/\{npc\}/g, npc ? npc.name : "someone");
  }

  function publishHistory(p) {
    const h = G.state.meta.history;
    h.ledger.forEach(e => { if (e.unread && h.year - e.year > 1) e.unread = false; });
    const e = h.ledger.filter(x => x.unread).sort((a, b) => b.salience - a.salience || b.year - a.year || b.id - a.id)[0];
    if (!e) return false;
    e.unread = false;
    p.rumor = { age: p.age, year: e.year, cat: e.category, text: e.text, historyId: e.id };
    G.state.addLog(e.text, "dim");
    return true;
  }

  // Add a player deed to the shared historical record without changing game outcomes.
  function recordMilestone(kind, p, rankName) {
    if (!p || !p.sect || !D().history.milestones[kind]) return null;
    if (kind === "promotion" && (p.sectRank || 0) < D().history.config.minRankRecord) return null;
    const h = G.state.meta.history, sect = p.sect, site = h.sites[sect] || h.world.place;
    const line = D().history.milestones[kind];
    return record(p, { type: "player_" + kind, category: "sect", source: "player_action", participants: [sect], site, salience: 4,
      cause: kind === "join" ? "the player joined the sect" : "the player passed a promotion trial", consequences: [kind === "join" ? "membership began at the outer disciple rank" : "sect rank advanced to " + (rankName || "a senior rank")],
      text: substitute(line, { year: h.year, actor: p.name, generation: p.generation || 1, sect, site, rank: rankName || "a senior rank" }) });
  }

  function recentForSect(name, count) {
    const h = G.state.meta.history, limit = count || D().history.config.sectNotes;
    return h.ledger.filter(e => e.category === "sect" && e.participants && e.participants.includes(name)).slice(-limit).reverse();
  }

  // Add this year's note. A recorded history item takes priority over atmospheric templates.
  function yearly(p) {
    if (p.age < 1) return;
    advance(p);
    if (publishHistory(p)) return;
    if (G.lifestyles && G.lifestyles.enabled() && G.lifestyles.tier(p) >= 1 && U.chance(0.28)) {
      const lLine = G.lifestyles.chronicleLine(p);
      if (lLine) {
        p.rumor = { age: p.age, cat: "life", text: lLine };
        G.state.addLog(lLine, "dim");
        return;
      }
    }
    const recent = p.chronicleSeen, weight = { relations: 2.2, school: 2.4, sect: 2, world: 1.2, market: 0.8, life: 0.7 };
    const cands = D().templates.filter(t => !recent.includes(t.id) && fits(p, t));
    if (!cands.length) { p.chronicleSeen = []; return; }
    let r = U.random() * cands.reduce((s, t) => s + (weight[t.cat] || 1), 0), pick = cands[0];
    for (const t of cands) { r -= weight[t.cat] || 1; if (r <= 0) { pick = t; break; } }
    recent.push(pick.id);
    while (recent.length > D().config.recent) recent.shift();
    const line = fill(p, pick);
    p.rumor = { age: p.age, cat: pick.cat, text: line };
    G.state.addLog(line, "dim");
  }

  G.chronicle = { ensure, advance, yearly, recordMilestone, recentForSect, ledger: () => G.state.meta.history.ledger.slice() };
})();
