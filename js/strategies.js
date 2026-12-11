/* Battle strategies from the Chinese and European military traditions (data/strategies.json). No DOM access.
   Strategies are learned over a lifetime (insight, study, victories, events) and equipped like arts.
   p.strats = { id: timesUsed }   p.stratEquip = [id]   p.skillOff = [skill ids you keep out of battles] */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const D = () => G.data.strategies;
  const cfg = () => D().config;
  const all = () => D().strategies;
  const def = id => all().find(s => s.id === id) || null;
  const ensure = p => { if (!p.strats) p.strats = {}; if (!p.stratEquip) p.stratEquip = []; if (!p.skillOff) p.skillOff = []; };
  const known = (p, id) => (ensure(p), p.strats[id] !== undefined);
  const slots = p => { const c = cfg(); return c.baseSlots + c.slotRealms.filter(r => p.realm >= r).length; };
  const equipped = p => (ensure(p), p.stratEquip.filter(id => known(p, id) && def(id)));
  const level = (p, id) => Math.min(cfg().maxLevel, 1 + Math.floor((p.strats[id] || 0) / cfg().levelUses));

  function canLearn(p, d) {
    const l = d.learn || {};
    return !known(p, d.id) && G.cond.value(p, "intelligence") >= (l.minInt || 0) && p.realm >= (l.minRealm || 0) && (p.wins || 0) >= (l.minWins || 0);
  }
  const learnable = p => all().filter(d => canLearn(p, d));

  function learn(p, id) {
    ensure(p);
    const d = id === "random" ? U.pick(learnable(p).length ? learnable(p) : [null]) : def(id);
    if (!d || known(p, d.id)) return null;
    p.strats[d.id] = 0;
    if (p.stratEquip.length < slots(p)) p.stratEquip.push(d.id);
    G.state.addLog("You learn a strategy: " + d.name + " (" + d.source + ").", "good", d.desc);
    return d;
  }

  function equip(p, id) { ensure(p); if (known(p, id) && !p.stratEquip.includes(id) && p.stratEquip.length < slots(p)) p.stratEquip.push(id); }
  function unequip(p, id) { ensure(p); p.stratEquip = p.stratEquip.filter(x => x !== id); }
  function toggleSkill(p, id) { ensure(p); const i = p.skillOff.indexOf(id); if (i >= 0) p.skillOff.splice(i, 1); else p.skillOff.push(id); }

  const ZERO = () => ({ dmg: 0, guard: 0, crit: 0, regen: 0, heal: 0, foeDmg: 0, foeEn: 0, flee: 0, dodge: 0 });
  function active(d, b) {
    const w = d.when || {}, me = b.me, foe = b.foe;
    if (w.turnMax && b.turn > w.turnMax) return false;
    if (w.turnMin && b.turn < w.turnMin) return false;
    if (w.hpBelow && me.hp / me.max >= w.hpBelow) return false;
    if (w.foeStronger && foe.realm <= me.realm) return false;
    if (w.foeHpBelow && foe.hp / foe.max >= w.foeHpBelow) return false;
    return true;
  }
  // Total strategy bonuses for the battle as it stands right now.
  function mods(p, b) {
    const m = ZERO();
    if (!b) return m;
    equipped(p).forEach(id => {
      const d = def(id);
      if (!active(d, b)) return;
      const k = 1 + cfg().levelBonus * (level(p, id) - 1);
      Object.keys(d.mods).forEach(key => { m[key] += d.mods[key] * (key === "flee" && d.mods[key] < 0 ? 1 : k); });
    });
    return m;
  }

  function afterBattle(p, result, foeRealm) {
    ensure(p);
    equipped(p).forEach(id => { p.strats[id] = (p.strats[id] || 0) + 1; });
    if (result === "win" && U.chance(cfg().winLearnChance * (foeRealm > p.realm ? 3 : 1))) { const l = learnable(p); if (l.length) learn(p, U.pick(l).id); }
  }

  function yearly(p) {
    ensure(p);
    if (p.age < 10 || !U.chance(cfg().insightChance * (1 + Math.min(2, (p.wins || 0) / 20)))) return;
    const l = learnable(p);
    if (l.length) { const d = learn(p, U.pick(l).id); if (d) G.state.addLog("It came to you after long thought.", "dim"); }
  }

  G.strategies = { all, def, ensure, known, slots, equipped, level, canLearn, learnable, learn, equip, unequip, toggleSkill, mods, afterBattle, yearly };
})();
