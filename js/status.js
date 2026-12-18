/* Status effects picked up from dangerous places (data/status.json). No DOM access.
   p.status  [{ id, since }]
   Each status has modifiers and a yearly cost, may fade by itself ("natural" chance a year), and can be cured by
   items, by a path or by sect services (medicinal elder, hall of discipline, forbidden rite). */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const D = () => G.data.status;
  const cfg = () => D().config;
  const all = () => D().statuses;
  const def = id => all().find(s => s.id === id) || null;
  const ensure = p => { if (!Array.isArray(p.status)) p.status = []; };
  const has = (p, id) => (ensure(p), p.status.some(s => s.id === id));
  const list = p => { ensure(p); return p.status.map(s => Object.assign({ d: def(s.id) }, s)).filter(s => s.d); };

  // Chance that talents and paths keep you from catching it at all.
  function resistChance(p, id) {
    let n = 0;
    (p.talents || []).forEach(t => { const d = G.talents.def(t); if (d && d.resist && d.resist.includes(id)) n++; });
    G.paths.held(p).forEach(e => { const a = G.paths.def(e.id), b = G.paths.def(e.origin); if ((a && a.resist && a.resist.includes(id)) || (b && b.resist && b.resist.includes(id))) n++; });
    return n ? 1 - Game.util.pow(1 - cfg().resistChance, n) : 0;
  }

  // Returns true if the status was caught.
  function add(p, id) {
    ensure(p);
    const d = def(id);
    if (!d || has(p, id)) return false;
    const r = resistChance(p, id);
    if (r && U.chance(r)) { G.state.addLog("Your body shrugs off the " + d.name.toLowerCase() + ".", "good"); return false; }
    if (p.status.length >= cfg().maxActive) return false;
    p.status.push({ id, since: p.age });
    G.state.addLog("You are afflicted: " + d.name + ". " + d.desc, "bad");
    return true;
  }
  function remove(p, id) { ensure(p); p.status = p.status.filter(s => s.id !== id); }

  function mod(p, key) {
    let sum = 0;
    (p.status || []).forEach(s => { const d = def(s.id); if (d && d.mods && d.mods[key]) sum += d.mods[key]; });
    return sum;
  }

  // Cure options for a status: free path cure, items you hold, sect services.
  function options(p, id) {
    const d = def(id), out = [];
    if (!d) return out;
    (d.cure.paths || []).forEach(pid => { if (G.paths.has(p, pid) || G.paths.held(p).some(e => e.id === pid)) out.push({ kind: "path", label: "Your " + G.paths.def(G.paths.held(p).find(e => e.id === pid || e.origin === pid).id).name + " purges it", free: true }); });
    (d.cure.items || []).forEach(iid => { const n = G.items.count(p, iid); if (n > 0) out.push({ kind: "item", item: iid, label: "Use " + G.items.def(iid).name + " (" + n + ")" }); });
    const sect = p.sect && G.sects.def(p.sect);
    if (sect) (d.cure.services || []).forEach(sv => {
      if (!(sect.services || []).includes(sv)) return;
      const c = cfg().services[sv], cost = serviceCost(p, sv, d);
      if (G.sects.rank(p) < c.minRank || d.sev < c.minSev || d.sev > c.maxSev) return;
      out.push({ kind: "service", service: sv, cost, chance: c.chance[d.sev], label: c.label + " (" + Object.keys(cost).map(k => cost[k] + " " + k).join(", ") + ", " + Math.round(c.chance[d.sev] * 100) + "%)", ok: (cost.merit || 0) <= (p.merit || 0) && (cost.gold || 0) <= p.gold });
    });
    return out;
  }
  function serviceCost(p, sv, d) { const c = cfg().services[sv], m = c.sevCostMult[d.sev] || 1, cost = {}; Object.keys(c.cost).forEach(k => { cost[k] = Math.round(c.cost[k] * m); }); return cost; }

  // Applies one cure option. Returns true if the status was cured.
  function cure(p, id, i) {
    const o = options(p, id)[i], d = def(id);
    if (!o || o.ok === false) return false;
    if (o.kind === "item") {
      G.items.add(p, o.item, -1);
      const it = G.items.def(o.item);
      if (it.tox) p.toxin = (p.toxin || 0) + it.tox;
      if (it.use) G.engine.applyEffects(p, it.use, "");
      remove(p, id);
      G.state.addLog("You use " + it.name + " and the " + d.name.toLowerCase() + " lifts.", "good");
      return true;
    }
    if (o.kind === "path") { remove(p, id); G.state.addLog("Your cultivation manual burns the " + d.name.toLowerCase() + " out of you.", "good"); return true; }
    p.merit -= o.cost.merit || 0; p.gold -= o.cost.gold || 0;
    if (o.cost.karma) p.stats.karma = G.stats.clampStat(p, "karma", p.stats.karma - o.cost.karma);
    if (U.chance(o.chance)) { remove(p, id); G.state.addLog("The " + cfg().services[o.service].label.toLowerCase() + " cures your " + d.name.toLowerCase() + ".", "good"); return true; }
    G.state.addLog("The treatment fails. The " + d.name.toLowerCase() + " remains.", "bad");
    return false;
  }

  // Once a year: costs, natural recovery, escalation.
  function yearly(p) {
    ensure(p);
    list(p).slice().forEach(s => {
      const d = s.d, hpChange = d.yearly.health ? Math.round(d.yearly.health * G.stats.hpScale(p)) : 0;
      if (hpChange) p.stats.health = Math.max(0, p.stats.health + hpChange);
      if (d.yearly.lifespan) p.lifespan += d.yearly.lifespan;
      if (d.yearly.karma) p.stats.karma = G.stats.clampStat(p, "karma", p.stats.karma + d.yearly.karma);
      if (hpChange || d.yearly.lifespan) G.state.addLog("The " + d.name.toLowerCase() + " takes its toll.", "bad", [hpChange ? "Hearts " + hpChange : "", d.yearly.lifespan ? "Lifespan " + d.yearly.lifespan : ""].filter(Boolean).join(", "));
      if (p.stats.health <= 0 && !p.deathCause) p.deathCause = "Died of " + d.name.toLowerCase();
      if (U.chance(d.natural)) { remove(p, d.id); G.state.addLog("The " + d.name.toLowerCase() + " finally fades.", "good"); return; }
      if (d.escalate && p.age - s.since >= d.escalate.after) { remove(p, d.id); G.state.addLog("Left untreated, your " + d.name.toLowerCase() + " has worsened.", "bad"); add(p, d.escalate.to); }
    });
  }

  G.status = { all, def, ensure, has, list, add, remove, mod, options, cure, yearly, resistChance };
})();
