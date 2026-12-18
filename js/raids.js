/* Dungeon raids and gates to other worlds (data/dungeons.json). No DOM access.
   A raid is a run of floors. After each floor the player chooses: press on, or retreat with the loot so far.
   Fights, traps, treasure and shrines fill the floors; the last floor is a boss. Losing loses the loot.
   p.raid = { id, floor, types[], loot: { gold, qi, items{} }, started }   p.pending = "__raid__" while it runs. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const PENDING = "__raid__";
  const D = () => G.data.dungeons;
  const cfg = () => D().config;
  const all = () => D().dungeons;
  const def = id => all().find(d => d.id === id) || null;
  const range = a => Array.isArray(a) ? U.rand(a[0], a[1]) : a;
  const E = () => G.engine;

  const eligible = (p, world) => all().filter(d => !!d.world === !!world && d.minRealm <= p.realm);

  function pickDef(p, which) {
    if (which && which !== "random" && which !== "gate") return def(which);
    const world = which === "gate";
    let pool = eligible(p, world);
    if (!pool.length) return null;
    // Favour places that suit your realm.
    const near = pool.filter(d => d.minRealm >= p.realm - 2);
    if (near.length) pool = near;
    return U.pick(pool);
  }

  function start(p, which) {
    if (p.raid || p.pending && p.pending !== PENDING) return false;
    const d = pickDef(p, which);
    if (!d) { G.state.addLog("There is nowhere dangerous enough for you to go yet.", "dim"); return false; }
    const n = U.rand(d.floors[0], d.floors[1]), types = [], c = cfg();
    const bag = [["fight", c.fightWeight], ["trap", c.trapWeight], ["treasure", c.treasureWeight], ["shrine", c.shrineWeight]];
    for (let i = 0; i < n - 1; i++) {
      let r = U.random() * bag.reduce((s, x) => s + x[1], 0), t = "fight";
      for (const [k, w] of bag) { r -= w; if (r <= 0) { t = k; break; } }
      if (i === 0 && t !== "fight" && U.chance(0.5)) t = "fight";
      types.push(t);
    }
    types.push("boss");
    p.raid = { id: d.id, floor: 0, types, loot: { gold: 0, qi: 0, items: {} }, started: p.age };
    p.pending = PENDING;
    G.state.addLog((d.world ? "A gate opens: " : "You head for ") + d.name + ". " + d.intro, "event", d.rule || "");
    return true;
  }

  const lootText = r => {
    const bits = [];
    if (r.loot.gold) bits.push(r.loot.gold + " gold");
    if (r.loot.qi) bits.push(r.loot.qi + " qi");
    Object.keys(r.loot.items).forEach(id => bits.push(r.loot.items[id] + "× " + G.items.def(id).name));
    return bits.length ? bits.join(", ") : "nothing yet";
  };

  function payout(p) {
    const r = p.raid;
    p.gold += r.loot.gold; p.qi += r.loot.qi;
    Object.keys(r.loot.items).forEach(id => G.items.add(p, id, r.loot.items[id]));
  }

  function finish(p) { p.raid = null; if (p.pending === PENDING) p.pending = null; }

  function retreat(p) {
    const r = p.raid, d = def(r.id);
    payout(p);
    G.state.addLog("You leave " + d.name + " alive, carrying " + lootText(r) + ".", "good");
    finish(p);
  }

  function fail(p) {
    const r = p.raid, d = def(r.id);
    G.state.addLog("You are driven out of " + d.name + " with nothing to show for it. The loot is gone (" + lootText(r) + ").", "bad");
    if (d.status && U.chance(0.4)) G.status.add(p, d.status);
    finish(p);
  }

  function complete(p) {
    const r = p.raid, d = def(r.id);
    payout(p);
    p.raidsDone = (p.raidsDone || 0) + 1;
    p.flags.raided = p.age;
    if (d.world) p.flags.crossedGate = p.age;
    G.state.addLog((d.world ? "You step back through the gate, changed. " : "You clear " + d.name + ". ") + "You bring out " + lootText(r) + ".", "good");
    const fx = JSON.parse(JSON.stringify(d.clear));
    finish(p);
    E().applyEffects(p, fx, "The deepest chamber gives up its prize.");
  }

  function addLoot(p, g, items) {
    const r = p.raid;
    if (g) r.loot.gold += g;
    items.forEach(id => { r.loot.items[id] = (r.loot.items[id] || 0) + 1; });
  }

  function pickFoe(p, d, boss) {
    if (boss) return U.pick(d.boss);
    const want = Math.max(0, Math.min(p.realm, d.enemy.maxRealm));
    let pool = (G.data.enemies || []).filter(e => e.kind === d.enemy.kind && e.realm <= d.enemy.maxRealm);
    if (!pool.length) pool = G.data.enemies;
    const best = Math.min(...pool.map(e => Math.abs(e.realm - want)));
    return U.pick(pool.filter(e => Math.abs(e.realm - want) === best));
  }

  // Resolve the next floor. Returns nothing; the state tells the story.
  function press(p) {
    const r = p.raid;
    if (!r || p.pending !== PENDING) return;
    const d = def(r.id), t = r.types[r.floor], c = cfg(), txt = d.text;
    r.floor++;
    const scale = 1 + 0.25 * p.realm;
    if (t === "fight" || t === "boss") {
      const boss = t === "boss";
      const rawFoe = pickFoe(p, d, boss);
      const foeDef = typeof rawFoe === "string" ? (G.data.enemies || []).find(e => e.id === rawFoe) : rawFoe;
      const foeId = foeDef ? foeDef.id : rawFoe;
      const foeRealm = Math.max(0, Math.min(G.data.realms.length - 1, p.realm + (boss ? c.bossOffset : c.fightRealmOffset)));
      const tc = G.paths && G.paths.canContractBeast ? G.paths.canContractBeast(p, foeDef, foeRealm) : { ok: false, reason: "" };
      if (tc.ok) {
        p.tameOffer = { enemyId: foeId, name: foeDef.name, kind: foeDef.kind, realm: foeRealm, reason: tc.reason, boss };
        p.pending = "__tame__";
        G.state.addLog("You encounter " + foeDef.name + " (" + G.data.realms[foeRealm].name + "). " + tc.reason + " You can bind it as your soldier or fight it.", "event");
        return;
      }
      if (tc.reason) G.state.addLog(tc.reason, "dim");
      p.pending = null;
      G.state.addLog((boss ? "The master of this place waits. " : "") + U.pick(txt.fight), "event");
      G.battle.start(p, { enemy: foeId, relative: true, realm: boss ? c.bossOffset : c.fightRealmOffset, canFlee: !boss,
        win: { effects: { raidStep: boss ? "boss" : "won" } }, lose: { effects: { raidStep: "fail" } }, flee: { effects: { raidStep: "retreat" } } },
        { src: "raid", id: r.id, floor: r.floor, floorType: boss ? "boss" : "fight", world: !!d.world });
      G.battle.auto(p);
      return;
    }
    if (t === "trap") {
      const safe = U.clamp(0.3 + G.cond.value(p, "luck") * 0.004 + G.cond.value(p, "intelligence") * 0.004 + p.realm * 0.03, 0.2, 0.9);
      if (U.chance(safe)) G.state.addLog(U.pick(txt.trap) + " You see it in time.", "dim");
      else {
        const h = Math.max(1, Math.round(range(c.trapHealth) * G.stats.hpScale(p)));
        p.stats.health = Math.max(0, p.stats.health - h);
        G.state.addLog(U.pick(txt.trap) + " It hurts.", "bad", "Hearts -" + G.stats.fmt(h));
        if (d.status && U.chance(0.3)) G.status.add(p, d.status);
      }
    } else if (t === "treasure") {
      const g = Math.round(range(d.gold) * scale), items = U.chance(0.55) ? [U.pick(d.items)] : [];
      addLoot(p, g, items);
      G.state.addLog(U.pick(txt.treasure) + " (" + g + " gold" + (items.length ? ", " + G.items.def(items[0]).name : "") + ")", "good");
    } else {
      const h = Math.max(1, Math.round(range(c.shrineHeal) * G.stats.hpScale(p))), q = Math.round(range(c.shrineQi) * scale);
      p.stats.health = G.stats.clampStat(p, "health", p.stats.health + h); r.loot.qi += q;
      G.state.addLog(U.pick(txt.shrine) + " You rest.", "good", "Hearts +" + G.stats.fmt(h) + ", qi +" + q + " (kept if you leave)");
    }
  }

  // Called by the engine when a raid fight ends (effect "raidStep").
  function step(p, what) {
    if (!p.raid) return;
    if (what === "won") p.pending = PENDING;
    else if (what === "boss") complete(p);
    else if (what === "fail") fail(p);
    else if (what === "retreat") retreat(p);
  }

  function tameAccept(p) {
    const o = p.tameOffer;
    if (!o || !p.raid) return false;
    const foeDef = (G.data.enemies || []).find(e => e.id === o.enemyId);
    if (foeDef) G.paths.contractBeast(p, foeDef, o.realm);
    p.raid.loot.qi += 10 * (o.realm + 1);
    p.tameOffer = null;
    if (o.boss) complete(p);
    else p.pending = PENDING;
    return true;
  }

  function tameDecline(p) {
    const o = p.tameOffer;
    if (!o || !p.raid) return false;
    const c = cfg(), r = p.raid, d = def(r.id) || {}, boss = o.boss, foeId = o.enemyId;
    p.tameOffer = null;
    p.pending = null;
    G.battle.start(p, { enemy: foeId, relative: true, realm: boss ? c.bossOffset : c.fightRealmOffset, canFlee: !boss,
      win: { effects: { raidStep: boss ? "boss" : "won" } }, lose: { effects: { raidStep: "fail" } }, flee: { effects: { raidStep: "retreat" } } },
      { src: "raid", id: r.id, floor: r.floor, floorType: boss ? "boss" : "fight", world: !!d.world });
    G.battle.auto(p);
    return true;
  }

  const current = p => (p.raid ? { d: def(p.raid.id), r: p.raid, next: p.raid.types[p.raid.floor], total: p.raid.types.length, loot: lootText(p.raid) } : null);

  G.raids = { PENDING, all, def, eligible, start, press, retreat, step, current, lootText, tameAccept, tameDecline };
})();
