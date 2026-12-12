/* Turn-based battles. No DOM access, so the Node simulator can fight too.

   A battle starts from an event outcome with  "battle": { ... }  (see CONTRIBUTING.md).
   While it is running the player has p.battle (plain data, so it saves and loads) and
   p.pending is "__battle__", which blocks every other action.

   Skills come from the arts a character has EQUIPPED. Enemies fight with the arts listed
   in data/enemies.json, built into skills by exactly the same code, so a Yellow-grade
   blade art behaves the same in anyone's hands.

   Numbers live in data/balance.json under "battle". */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const cfg = () => G.data.balance.battle;
  const PENDING = "__battle__";

  const scaleOf = realm => 1 + cfg().realmScale * realm;
  const maxHpOf = (realm, mult) => Math.round((cfg().hpBase + cfg().hpPerRealm * realm) * (mult || 1));
  const maxEnOf = (realm, intel) => Math.round(cfg().energyBase + cfg().energyPerRealm * realm + (intel || 0) * cfg().energyInt);

  /* ---------- enemies ---------- */
  const enemyDef = id => (G.data.enemies || []).find(e => e.id === id) || null;
  const foeDefOf = b => b.foe.def || enemyDef(b.foe.id); // people you fight carry their own definition

  // Picks an enemy for an event: an id, a list of ids, or { kind, offset }.
  function pickEnemy(p, spec) {
    if (spec && spec.npc) return G.people.fightDef(p);
    if (spec && spec.cast) return G.people.fightDef(p, G.people.castNpc(p, spec.cast === "foe" ? p.castFoe : spec.cast));
    const list = G.data.enemies || [];
    if (typeof spec === "string") return enemyDef(spec);
    if (Array.isArray(spec)) return enemyDef(U.pick(spec));
    const want = Math.max(0, p.realm + (spec.offset || 0));
    let pool = list.filter(e => !spec.kind || e.kind === spec.kind);
    if (!pool.length) pool = list;
    const best = Math.min(...pool.map(e => Math.abs(e.realm - want)));
    pool = pool.filter(e => Math.abs(e.realm - want) === best);
    return U.pick(pool);
  }

  /* ---------- skills (built from cultivation manuals) ---------- */
  // Riders: the special effects a skill can carry (data/skillfx.json lists them, skills name them in "fx").
  // Each one sets fields on the built skill and returns a short phrase for the tooltip.
  // m is the magnitude: it grows with the skill's rank and the manual's grade.
  const R = {
    bleed: (o, m) => { o.bleed = { pct: 0.14 * m, turns: 3 }; return "leaves a bleeding wound"; },
    burn: (o, m) => { o.burn = { pct: 0.24 * m, turns: 2 }; return "sets the foe ablaze"; },
    poison: (o, m) => { o.poison = { pct: 0.08 * m, turns: 4 }; return "poisons, worse each turn"; },
    lifesteal: (o, m) => { o.lifesteal = Math.min(0.6, 0.16 + 0.07 * m); return "drinks a share of the damage as health"; },
    pierce: o => { o.pierce = true; return "ignores guard"; },
    keen: (o, m) => { o.crit = (o.crit || 0) + Math.min(0.5, 0.15 + 0.05 * m); return "strikes true: crits often"; },
    sunder: (o, m) => { o.armorbreak = { pct: Math.min(0.4, 0.1 + 0.06 * m), turns: 3 }; return "shatters their guard for 3 turns"; },
    stun: (o, m) => { o.stun = Math.min(0.5, (o.stun || 0) + 0.12 + 0.06 * m); return "may stun"; },
    drain: (o, m) => { o.drain = Math.round(6 + 4 * m); return "drains the foe's energy"; },
    execute: (o, m) => { o.execute = 0.35 + 0.2 * m; return "finishes the wounded"; },
    flurry: (o, m) => { o.hits = m > 1.6 ? 3 : 2; o.hitMult = o.hits === 3 ? 0.46 : 0.62; return "strikes " + o.hits + " times"; },
    recoil: (o, m) => { o.rage = 0.3 + 0.12 * m; o.recoil = 0.12; return "reckless: far stronger, but wounds you"; },
    opener: (o, m) => { o.opener = 0.5 + 0.2 * m; return "devastating against an unhurt foe"; },
    desperate: (o, m) => { o.desperate = 0.5 + 0.2 * m; return "grows deadlier the more you are hurt"; },
    mark: (o, m) => { o.mark = { mult: 1 + Math.min(0.5, 0.12 + 0.05 * m), turns: 3 }; return "marks the foe: they take more damage"; },
    silence: (o, m) => { o.silence = { turns: m > 1.7 ? 3 : 2 }; return "seals the foe's skills for " + o.silence.turns + " turns"; },
    hex: (o, m) => { o.curse = { mult: Math.max(0.5, 0.82 - 0.04 * m), turns: 2 }; return "weakens the foe's attacks"; },
    reflect: (o, m) => { o.reflect = { pct: Math.min(0.8, 0.2 + 0.1 * m), turns: 3 }; return "reflects damage back at attackers"; },
    riposte: (o, m) => { o.riposte = { pct: 0.8 + 0.3 * m, turns: 3 }; return "answers each blow with a counter-strike"; },
    cleanse: o => { o.cleanse = true; return "purges wounds, curses and marks"; },
    absorb: (o, m) => { o.absorb = { pct: Math.min(0.9, 0.3 + 0.1 * m), turns: 3 }; return "turns damage taken into energy"; },
    stoneskin: o => { o.stoneskin = { turns: 3 }; return "immune to stuns"; },
    regen: (o, m) => { o.regen = { pct: 0.05 * m, turns: 3 }; return "heals a little every turn"; },
    lifebloom: (o, m) => { o.lifebloom = 0.5 + 0.1 * m; return "turns healing into a shield too"; },
    rally: (o, m) => { o.enPct = (o.enPct || 0) + Math.min(0.4, 0.12 + 0.04 * m); return "restores energy"; },
    haste: (o, m) => { o.haste = { chance: Math.min(0.75, 0.3 + 0.1 * m), turns: 3 }; return "quickens you: chance to act twice"; },
    charge: (o, m) => { o.charge = { mult: 1.4 + 0.2 * m }; return "your next skill hits much harder"; },
    fortune: (o, m) => { o.fortune = { crit: Math.min(0.5, 0.15 + 0.05 * m), turns: 3 }; return "crits become likelier for 3 turns"; },
    free: o => { o.free = true; return "your next skill costs nothing"; }
  };
  const RIDER_IDS = Object.keys(R);
  const FOE_RIDERS = ["mark", "silence", "sunder", "hex"];
  // Cost of carrying a rider, in energy.
  const RIDER_COST = { flurry: 3, execute: 2, recoil: 0, opener: 1, desperate: 1, free: -2, charge: 1, haste: 2, absorb: 1, riposte: 1, reflect: 1 };
  const magOf = (rank, g) => (0.8 + 0.14 * ((rank || 1) - 1)) * (1 + 0.1 * (g - 1));

  function skillOf(d, s, realm) {
    const c = cfg(), g = d.grade, mag = 1 + (g - 1) * 0.25, S = scaleOf(realm);
    const o = { id: d.id, name: d.name, type: d.type, sub: d.sub, grade: g, rank: d.rank || 0, cost: c.skill.costBase + c.skill.costPerGrade * g, fx: d.fx || [] };
    switch (d.type) {
      case "attack":
        o.kind = "attack"; o.base = (c.skill.base + c.skill.perGrade * g) * s * S;
        if (d.sub === "spell" || d.sub === "soul") { o.pierce = true; o.cost += 2; }
        if (d.sub === "soul") o.drain = 8 + 3 * g;
        if (d.sub === "blade") o.crit = 0.25;
        if (d.sub === "fist") o.stun = 0.15;
        o.tip = "Damage" + (o.pierce ? ", ignores guard" : "") + (o.crit ? ", crits often" : "") + (o.stun ? ", may stun" : "") + (o.drain ? ", drains energy" : "");
        break;
      case "defense":
        o.kind = "guard";
        if (d.sub === "evasion") { o.dodge = { chance: Math.min(0.85, 0.5 + 0.05 * g), turns: 2 }; o.tip = "Dodge attacks for 2 turns"; }
        else if (d.sub === "barrier") { o.shield = Math.round(18 * S * mag * s); o.tip = "Raise a shield"; }
        else { o.guard = { pct: Math.min(0.8, 0.45 + 0.05 * g), turns: d.sub === "warding" ? 3 : 2 }; o.tip = "Take much less damage for " + o.guard.turns + " turns"; }
        break;
      case "vitality":
        o.kind = "heal";
        if (d.sub === "endurance") { o.heal = 0.1 * mag * s; o.guard = { pct: 0.3, turns: 2 }; o.tip = "Heal a little and harden"; }
        else if (d.sub === "rebirth") { o.heal = 0.2 * mag * s; o.revive = 0.2 + 0.03 * g; o.tip = "Heal, and rise once if struck down"; }
        else { o.heal = 0.2 * mag * s; o.tip = "Heal"; }
        o.heal = Math.min(0.6, o.heal);
        break;
      case "support":
        o.kind = "buff";
        if (d.sub === "curse") { o.curse = { mult: Math.max(0.5, 0.72 - 0.02 * g), turns: 3 }; o.tip = "Weaken the enemy's attacks for 3 turns"; }
        else if (d.sub === "formation") { o.shield = Math.round(12 * S * mag * s); o.guard = { pct: 0.3, turns: 2 }; o.tip = "Shield and harden"; }
        else if (d.sub === "alchemy") { o.heal = 0.12 * s; o.buff = { mult: 1.15, turns: 2 }; o.tip = "Heal and sharpen"; }
        else { o.buff = { mult: 1.25 + 0.05 * g, turns: 3 }; o.en = 8; o.tip = "Boost your damage for 3 turns"; }
        break;
      default: // cultivation
        o.kind = "focus";
        if (d.sub === "refining") { o.free = true; o.en = 10; o.tip = "Your next skill costs nothing"; }
        else if (d.sub === "meditation") { o.heal = 0.1; o.enPct = 0.25; o.tip = "Recover energy and a little health"; }
        else if (d.sub === "absorption") { o.heal = 0.06; o.enPct = 0.25 + 0.03 * g; o.tip = "Draw in energy"; }
        else { o.enPct = 0.3 + 0.03 * g; o.tip = "Recover energy"; }
        o.cost = 0;
    }
    const m = magOf(d.rank, g), phrases = [];
    (d.fx || []).forEach(id => { if (R[id]) { phrases.push(R[id](o, m)); o.cost = Math.max(0, o.cost + (RIDER_COST[id] === undefined ? 1 : RIDER_COST[id])); } });
    if (phrases.length) o.tip += ". " + phrases.map((x, i) => (i ? x : x.charAt(0).toUpperCase() + x.slice(1))).join("; ");
    if (o.heal) o.heal = Math.min(0.6, o.heal);
    if (o.lifebloom && o.heal) { o.shield = (o.shield || 0) + Math.round(maxHpOf(realm) * o.heal * o.lifebloom); }
    if (o.kind === "attack") {
      const dots = ["bleed", "burn", "poison"].reduce((n, k) => n + (o[k] ? o[k].pct * o[k].turns * (k === "poison" ? 1.7 : 0.9) : 0), 0);
      o.score = o.base * ((o.hits || 1) * (o.hitMult || 1)) * (1 + (o.execute ? 0.12 : 0) + (o.opener ? 0.1 : 0) + (o.rage || 0) * 0.8 + (o.crit ? 0.12 : 0) + (o.pierce ? 0.12 : 0) + (o.lifesteal ? 0.18 : 0) + (o.desperate ? 0.12 : 0) + dots);
    }
    return o;
  }

  // A one-line description of a skill from a manual's list (what it does in battle, and its passive bonus).
  function skillTip(s, d) {
    const sd = { id: s.id, name: s.name, type: s.type, sub: s.sub, fx: s.fx, rank: s.tier, grade: Math.min(6, (d ? d.grade : 2) + Math.floor(s.tier / 5)) };
    const o = s.type ? skillOf(sd, 1, 0) : null, pas = s.mods && G.items.modText ? G.items.modText(s.mods, 1) : "";
    return (o ? o.tip + " (" + o.cost + " energy)" : "") + (o && pas ? " · " : "") + (pas ? "Passive: " + pas : "");
  }

  function playerSkills(p) {
    const off = p.skillOff || [];
    return G.paths.battleDefs(p).map(b => skillOf(b.def, b.scale, p.realm)).filter(s => !off.includes(s.id));
  }

  function foeSkills(def, realm) {
    const out = [];
    (def.methods || []).forEach(id => { const d = G.paths.def(id); if (d) out.push(skillOf(d, cfg().foeMastery, realm)); });
    (def.moves || []).forEach(m => out.push({ id: "move:" + m.name, name: m.name, kind: m.kind || "attack", type: "move", sub: "natural", grade: 1, cost: m.cost || 0,
      base: (m.mult || 1) * cfg().strike * scaleOf(realm), tip: "", pierce: !!m.pierce, stun: m.stun || 0, crit: m.crit || 0, heal: m.heal || 0,
      buff: m.buff, curse: m.curse, guard: m.guard, dodge: m.dodge, shield: m.shield ? Math.round(m.shield * scaleOf(realm)) : 0, en: m.en || 0 }));
    if (!out.some(s => s.cost === 0 && s.kind === "attack")) out.push({ id: "move:strike", name: "attacks", kind: "attack", type: "move", sub: "natural", grade: 1, cost: 0, base: cfg().strike * scaleOf(realm), tip: "" });
    return out;
  }

  /* ---------- starting a fight ---------- */
  function newFx() { return {}; }

  function start(p, spec) {
    const def = pickEnemy(p, spec.enemy);
    if (!def) return false;
    const c = cfg();
    const er = Math.max(0, Math.min(10, (spec.relative ? p.realm : def.realm) + (spec.realm || 0)));
    const health = p.stats.health;
    const myMax = maxHpOf(p.realm, 1);
    const myHp = Math.max(1, Math.round(myMax * (c.healthFloor + (1 - c.healthFloor) * health / 100)));
    const myEn = maxEnOf(p.realm, G.cond.value(p, "intelligence"));
    p.battle = {
      spec: { lethal: !!spec.lethal, canFlee: spec.canFlee !== false, win: spec.win || null, lose: spec.lose || null, flee: spec.flee || null },
      foe: { id: def.id, def: def.npc ? def : undefined, name: def.name, realm: er, hp: maxHpOf(er, def.hp), max: maxHpOf(er, def.hp), en: maxEnOf(er, 30), enMax: maxEnOf(er, 30), fx: newFx() },
      me: { realm: p.realm, hp: myHp, max: myMax, startHp: myHp, startHealth: health, en: myEn, enMax: myEn, fx: newFx() },
      turn: 1, over: null, log: [(def.intro || def.name + " stands in your way.")]
    };
    const eq = G.strategies.equipped(p);
    if (eq.length) p.battle.log.push("Strategy: " + eq.map(id => G.strategies.def(id).name).join(", ") + ".");
    p.pending = PENDING;
    return true;
  }

  /* ---------- the fighting ---------- */
  function line(b, text) { b.log.push(text); if (b.log.length > 40) b.log.shift(); }

  const basicOf = (b, c, info) => cfg().strike * scaleOf(c.realm) * (1 + Math.min(info.power || 0, cfg().powerCap) / cfg().powerDiv);

  function addDot(c, k, dmg, turns) {
    c.fx.dots = c.fx.dots || [];
    const d = c.fx.dots.find(x => x.k === k);
    if (d) { d.dmg = Math.max(d.dmg, dmg); d.turns = Math.max(d.turns, turns); } else c.fx.dots.push({ k, dmg, turns });
  }

  // Damage one combatant does to another (one blow). Riders that follow a blow are in afterHit.
  function strike(b, who, a, t, aInfo, tInfo, base, sk) {
    const c = cfg();
    const dodge = t.fx.dodge;
    if (!dodge && tInfo.dodgeAdd && U.random() < tInfo.dodgeAdd) { line(b, tInfo.name + " read the blow and slip away."); return 0; }
    if (dodge && U.random() < dodge.chance) { line(b, tInfo.name + " slips away from " + (sk ? sk.name : "the blow") + "."); return 0; }
    let dmg = base * (1 + Math.min(aInfo.power, c.powerCap) / c.powerDiv) * (0.9 + U.random() * 0.2);
    if (a.fx.buff) dmg *= a.fx.buff.mult;
    if (a.fx.curse) dmg *= a.fx.curse.mult;
    if (sk) {
      if (a.fx.charge && sk.kind === "attack") { dmg *= a.fx.charge.mult; delete a.fx.charge; }
      if (sk.rage) dmg *= 1 + sk.rage;
      if (sk.opener && (b.turn === 1 || t.hp >= t.max)) dmg *= 1 + sk.opener;
      if (sk.execute && t.hp / t.max < 0.35) dmg *= 1 + sk.execute;
      if (sk.desperate) dmg *= 1 + sk.desperate * (1 - Math.max(0, a.hp) / a.max);
    }
    if (t.fx.mark) dmg *= t.fx.mark.mult;
    const critP = c.crit.base + aInfo.luck * c.crit.luck + (sk && sk.crit ? sk.crit : 0) + (aInfo.critAdd || 0) + (a.fx.fortune ? a.fx.fortune.crit : 0);
    let crit = false;
    if (U.random() < critP) { dmg *= c.crit.mult; crit = true; }
    let red = 0;
    if (!(sk && sk.pierce)) {
      red = Math.min(0.8, Math.max(0, tInfo.guard + (t.fx.guard ? t.fx.guard.pct : 0) - (t.fx.armorbreak ? t.fx.armorbreak.pct : 0)));
      dmg *= 1 - red;
    }
    dmg = Math.max(1, Math.round(dmg * (aInfo.dmgMult || 1)));
    if (t.fx.shield) { const ab = Math.min(t.fx.shield, dmg); t.fx.shield -= ab; dmg -= ab; if (!t.fx.shield) delete t.fx.shield; }
    t.hp -= dmg;
    const me = aInfo.name === "You";
    const act = sk && (sk.type !== "move" || !/^[a-z]/.test(sk.name)) ? (me ? "use " : "uses ") + sk.name : sk ? sk.name : me ? "strike" : "strikes";
    line(b, aInfo.name + " " + act + (crit ? " (critical!)" : "") + ": " + dmg + " damage.");
    if (dmg > 0) {
      if (t.fx.reflect) { const r = Math.max(1, Math.round(dmg * t.fx.reflect.pct)); a.hp -= r; line(b, r + " damage is thrown back at " + aInfo.name.replace("You", "you") + "."); }
      if (t.fx.absorb) t.en = Math.min(t.enMax, t.en + Math.round(dmg * t.fx.absorb.pct * 0.5));
      if (t.fx.riposte && t.hp > 0 && a.hp > 0) { const r = Math.max(1, Math.round(basicOf(b, t, tInfo) * t.fx.riposte.pct)); a.hp -= r; line(b, tInfo.name + " answers with a counter-strike: " + r + " damage."); }
    }
    if (t.hp <= 0 && t.fx.revive) { t.hp = Math.round(t.max * t.fx.revive); delete t.fx.revive; line(b, tInfo.name + " rises again from the brink!"); }
    return dmg;
  }

  // What follows a landed attack: wounds, stuns, theft of life, curses.
  function afterHit(b, a, t, aInfo, tInfo, sk, total) {
    if (sk.stun && U.random() < sk.stun && !t.fx.stunImmune && t.hp > 0) { t.fx.stun = 1; line(b, tInfo.name + " is stunned!"); }
    if (sk.drain) t.en = Math.max(0, t.en - sk.drain);
    const dm = (aInfo.dmgMult || 1) * (1 + Math.min(aInfo.power, cfg().powerCap) / cfg().powerDiv);
    if (t.hp > 0) ["bleed", "burn", "poison"].forEach(k => { if (sk[k]) { addDot(t, k, Math.max(1, Math.round(sk.base * sk[k].pct * dm)), sk[k].turns); line(b, tInfo.name + (k === "bleed" ? " is bleeding." : k === "burn" ? " is burning." : " is poisoned.")); } });
    if (sk.lifesteal) { const h = Math.max(1, Math.round(total * sk.lifesteal)); a.hp = Math.min(a.max, a.hp + h); line(b, aInfo.name + (aInfo.name === "You" ? " drink in " : " drinks in ") + h + " health."); }
    if (sk.recoil) { const r = Math.max(1, Math.round(total * sk.recoil)); a.hp = Math.max(1, a.hp - r); line(b, "The reckless blow costs " + aInfo.name.replace("You", "you") + " " + r + " health."); }
    if (sk.armorbreak && t.hp > 0) { t.fx.armorbreak = { pct: sk.armorbreak.pct, turns: sk.armorbreak.turns }; line(b, tInfo.name + "'s guard cracks."); }
    if (sk.mark && t.hp > 0) { t.fx.mark = { mult: sk.mark.mult, turns: sk.mark.turns }; line(b, tInfo.name + " is marked."); }
    if (sk.silence && t.hp > 0) { t.fx.silence = { turns: sk.silence.turns }; line(b, tInfo.name + "'s skills are sealed."); }
    if (sk.curse && t.hp > 0) { t.fx.curse = { mult: sk.curse.mult, turns: sk.curse.turns }; line(b, tInfo.name + " is weakened."); }
  }

  function useAttack(b, who, a, t, aInfo, tInfo, base, sk) {
    if (!sk || sk.kind !== "attack") { const d = strike(b, who, a, t, aInfo, tInfo, base, sk); if (sk && d > 0) afterHit(b, a, t, aInfo, tInfo, sk, d); return d; }
    const n = sk.hits || 1;
    let total = 0;
    for (let i = 0; i < n && t.hp > 0 && a.hp > 0; i++) total += strike(b, who, a, t, aInfo, tInfo, base * (sk.hitMult || 1), sk);
    if (total > 0) afterHit(b, a, t, aInfo, tInfo, sk, total);
    applySupport(b, a, t, aInfo, tInfo, sk, true);
    return total;
  }

  // Self and foe effects of a skill. fromAttack: the damage has already been dealt, so foe-side riders are skipped.
  function applySupport(b, a, t, aInfo, tInfo, sk, fromAttack) {
    const c = a;
    if (sk.cleanse) { delete c.fx.dots; ["curse", "mark", "armorbreak", "silence", "stun"].forEach(k => delete c.fx[k]); line(b, aInfo.name + " purge" + (aInfo.name === "You" ? "" : "s") + " every lingering ill."); }
    if (!fromAttack || sk.kind !== "attack") {
      if (sk.heal) { const h = Math.round(c.max * sk.heal); c.hp = Math.min(c.max, c.hp + h); line(b, aInfo.name + " recovers " + h + " health."); }
      if (sk.enPct) { const e = Math.round(c.enMax * sk.enPct); c.en = Math.min(c.enMax, c.en + e); line(b, aInfo.name + " gathers " + e + " energy."); }
      if (sk.en) c.en = Math.min(c.enMax, c.en + sk.en);
      if (sk.guard) { if (!c.fx.guard || c.fx.guard.pct < sk.guard.pct) c.fx.guard = { pct: sk.guard.pct, turns: sk.guard.turns }; line(b, aInfo.name + " braces."); }
      if (sk.dodge) { c.fx.dodge = { chance: sk.dodge.chance, turns: sk.dodge.turns }; line(b, aInfo.name + " becomes hard to hit."); }
      if (sk.shield) { c.fx.shield = (c.fx.shield || 0) + sk.shield; line(b, aInfo.name + " raises a shield (" + sk.shield + ")."); }
      if (sk.buff) { c.fx.buff = { mult: sk.buff.mult, turns: sk.buff.turns }; line(b, aInfo.name + " grows stronger."); }
      if (sk.curse) { t.fx.curse = { mult: sk.curse.mult, turns: sk.curse.turns }; line(b, tInfo.name + " is weakened."); }
      if (sk.mark) { t.fx.mark = { mult: sk.mark.mult, turns: sk.mark.turns }; line(b, tInfo.name + " is marked."); }
      if (sk.silence) { t.fx.silence = { turns: sk.silence.turns }; line(b, tInfo.name + "'s skills are sealed."); }
      if (sk.armorbreak) { t.fx.armorbreak = { pct: sk.armorbreak.pct, turns: sk.armorbreak.turns }; line(b, tInfo.name + "'s guard cracks."); }
    } else if (sk.enPct) { c.en = Math.min(c.enMax, c.en + Math.round(c.enMax * sk.enPct)); }
    ["reflect", "riposte", "absorb", "regen", "haste", "fortune"].forEach(k => { if (sk[k]) c.fx[k] = Object.assign({}, sk[k]); });
    if (sk.reflect) line(b, aInfo.name + (aInfo.name === "You" ? " are wrapped" : " is wrapped") + " in a rebounding force.");
    if (sk.riposte) line(b, aInfo.name + " take" + (aInfo.name === "You" ? "" : "s") + " a counter-stance.");
    if (sk.absorb) line(b, aInfo.name + " open" + (aInfo.name === "You" ? "" : "s") + " to the incoming force.");
    if (sk.haste) line(b, aInfo.name + (aInfo.name === "You" ? " feel" : " feels") + " time slow down.");
    if (sk.stoneskin) c.fx.stunImmune = { turns: sk.stoneskin.turns };
    if (sk.charge) { c.fx.charge = { mult: sk.charge.mult }; line(b, aInfo.name + " gather" + (aInfo.name === "You" ? "" : "s") + " strength for the next blow."); }
    if (sk.free) c.fx.free = true;
    if (sk.revive) c.fx.revive = sk.revive;
  }

  const meInfo = p => { const m = G.strategies.mods(p, p.battle); return { name: "You", power: G.items.mod(p, "power"), luck: G.cond.value(p, "luck"), guard: Math.max(0, Math.min(cfg().guardCap + 0.15, G.items.mod(p, "guard") * cfg().guardShare + m.guard)), dmgMult: 1 + m.dmg, critAdd: m.crit, dodgeAdd: m.dodge }; };
  const foeInfo = (b, def, p) => ({ name: def.name, power: def.power || 0, luck: def.luck || 10, guard: def.guard || 0, dmgMult: (def.dmg || 1) * (1 + (p ? G.strategies.mods(p, b).foeDmg : 0)) });

  const TIMED = ["guard", "dodge", "buff", "curse", "mark", "armorbreak", "silence", "reflect", "riposte", "absorb", "regen", "haste", "fortune", "stunImmune"];
  function tick(b, c, name, extra) {
    if (extra) { c.en = Math.max(0, Math.min(c.enMax, c.en + (extra.en || 0))); if (extra.heal) c.hp = Math.min(c.max, c.hp + Math.round(c.max * extra.heal)); }
    if (c.fx.regen) { const h = Math.max(1, Math.round(c.max * c.fx.regen.pct)); c.hp = Math.min(c.max, c.hp + h); line(b, name + (name === "You" ? " mend " : " mends ") + h + " health."); }
    if (c.fx.dots) {
      c.fx.dots.forEach(d => {
        c.hp -= d.dmg;
        line(b, (d.k === "bleed" ? "Bleeding" : d.k === "burn" ? "Flames" : "Poison") + " cost" + (name === "You" ? "s you " : "s " + name + " ") + d.dmg + ".");
        if (d.k === "poison") d.dmg = Math.round(d.dmg * 1.4);
        d.turns--;
      });
      c.fx.dots = c.fx.dots.filter(d => d.turns > 0);
      if (!c.fx.dots.length) delete c.fx.dots;
    }
    TIMED.forEach(k => { if (c.fx[k] && --c.fx[k].turns <= 0) delete c.fx[k]; });
    c.en = Math.min(c.enMax, c.en + cfg().energyRegen);
  }

  // One combatant takes an action. action: { type:"strike"|"defend"|"skill"|"item", id }
  function doAction(p, who, action) {
    const b = p.battle, foeD = foeDefOf(b);
    const a = who === "me" ? b.me : b.foe, t = who === "me" ? b.foe : b.me;
    const aInfo = who === "me" ? meInfo(p) : foeInfo(b, foeD, p), tInfo = who === "me" ? foeInfo(b, foeD, p) : meInfo(p);
    if (a.fx.stun) { delete a.fx.stun; line(b, aInfo.name + (who === "me" ? " are" : " is") + " stunned and lose" + (who === "me" ? "" : "s") + " the turn."); return; }
    const c = cfg();
    if (action.type === "defend") {
      a.fx.guard = { pct: c.defendReduce, turns: 1 }; a.en = Math.min(a.enMax, a.en + c.defendEnergy);
      line(b, aInfo.name + (who === "me" ? " guard" : " guards") + " and catch" + (who === "me" ? "" : "es") + " a breath."); return;
    }
    if (action.type === "item") {
      const d = G.items.def(action.id);
      if (!d || !d.use || !d.use.health || G.items.count(p, action.id) < 1) return;
      G.items.add(p, action.id, -1);
      const h = Math.round(a.max * Math.min(0.9, d.use.health / 100));
      a.hp = Math.min(a.max, a.hp + h); line(b, "You swallow a " + d.name + " and recover " + h + " health."); return;
    }
    if (action.type === "skill" && a.fx.silence) { line(b, aInfo.name + (who === "me" ? " cannot call on your skills" : " cannot call on its skills") + "!"); action = { type: "strike" }; }
    if (action.type === "skill") {
      const sk = (who === "me" ? playerSkills(p) : foeSkills(foeD, b.foe.realm)).find(s => s.id === action.id);
      if (sk) {
        const cost = a.fx.free ? 0 : sk.cost;
        if (a.en >= cost) {
          a.en -= cost; if (a.fx.free && sk.cost) delete a.fx.free;
          if (sk.kind === "attack") useAttack(b, who, a, t, aInfo, tInfo, sk.base, sk);
          else applySupport(b, a, t, aInfo, tInfo, sk);
          return;
        }
      }
    }
    // basic strike (also the fallback when a skill is unaffordable)
    const sk = who === "foe" ? foeSkills(foeD, b.foe.realm).find(s => s.cost === 0 && s.kind === "attack") : null;
    a.en = Math.min(a.enMax, a.en + c.strikeEnergy);
    useAttack(b, who, a, t, aInfo, tInfo, sk ? sk.base : c.strike * scaleOf(who === "me" ? p.realm : b.foe.realm), who === "foe" ? sk : null);
  }

  /* ---------- the player's side ---------- */
  function skillsFor(p) { return p.battle ? playerSkills(p) : []; }

  function healItems(p) {
    return G.items.all().filter(d => d.type === "consumable" && d.use && d.use.health > 0 && G.items.count(p, d.id) > 0);
  }

  function fleeChance(p) {
    const b = p.battle, c = cfg();
    return U.clamp(c.fleeBase + G.cond.value(p, "luck") * c.fleeLuck - (b.foe.realm - p.realm) * c.fleePerRealmGap + G.strategies.mods(p, b).flee, 0.05, 0.95);
  }

  // The enemy decides what to do.
  function foeChoice(p) {
    const b = p.battle, def = foeDefOf(b), f = b.foe, sks = foeSkills(def, f.realm);
    const hpR = f.hp / f.max;
    const usable = sks.filter(s => s.cost <= f.en);
    const heal = usable.find(s => s.kind === "heal" || (s.heal && s.kind !== "attack"));
    if (hpR < 0.35 && heal && U.random() < 0.6) return { type: "skill", id: heal.id };
    const pool = [];
    usable.forEach(s => {
      if (s.kind === "attack") pool.push([s, s.cost ? 3 : 2]);
      else if (s.kind === "buff") { if (!(s.buff && f.fx.buff) && !(s.curse && b.me.fx.curse)) pool.push([s, 2]); }
      else if (s.kind === "guard") { if (hpR < 0.7 && !f.fx.guard && !f.fx.dodge) pool.push([s, 2]); }
      else if (s.kind === "focus") { if (f.en < f.enMax * 0.4) pool.push([s, 3]); }
      else if (s.kind === "heal") { if (hpR < 0.6) pool.push([s, 2]); }
    });
    if (!pool.length) return { type: "strike" };
    let r = U.random() * pool.reduce((s, x) => s + x[1], 0);
    for (const [s, w] of pool) { r -= w; if (r <= 0) return { type: "skill", id: s.id }; }
    return { type: "strike" };
  }

  // How much a non-attack skill is worth using right now (0 = not worth it).
  function usefulNow(s, me, foe, hpR) {
    let v = 0;
    const covered = me.fx.guard || me.fx.dodge || me.fx.shield;
    if (s.heal && hpR < 0.6) v += 3 * (1 - hpR);
    if (s.regen && !me.fx.regen && hpR < 0.85) v += 1.5;
    if (s.revive && !me.fx.revive && hpR < 0.7) v += 1.2;
    if ((s.guard || s.dodge || s.shield || s.stoneskin) && !covered && hpR < 0.75) v += 1.6;
    if (s.reflect && !me.fx.reflect && hpR < 0.9) v += 1.4;
    if (s.riposte && !me.fx.riposte) v += 1.4;
    if (s.absorb && !me.fx.absorb && me.en < me.enMax * 0.6) v += 1.2;
    if (s.cleanse && (me.fx.dots || me.fx.curse || me.fx.mark || me.fx.silence || me.fx.armorbreak)) v += 2.5;
    if (s.buff && !me.fx.buff && foe.hp / foe.max > 0.4) v += 2;
    if (s.haste && !me.fx.haste && foe.hp / foe.max > 0.35) v += 1.8;
    if (s.charge && !me.fx.charge) v += 1.8;
    if (s.fortune && !me.fx.fortune) v += 1.2;
    if (s.curse && !foe.fx.curse && foe.hp / foe.max > 0.5) v += 1.8;
    if (s.mark && !foe.fx.mark && foe.hp / foe.max > 0.4) v += 1.8;
    if (s.silence && !foe.fx.silence) v += 1;
    if (s.armorbreak && !foe.fx.armorbreak) v += 1.2;
    if ((s.enPct || s.en) && me.en < me.enMax * 0.35) v += 2;
    if (s.free && !me.fx.free && me.en < me.enMax * 0.5) v += 1;
    return v;
  }

  // What a sensible player would do (used by the Auto button and the simulator).
  function autoChoice(p) {
    const b = p.battle, me = b.me, foe = b.foe, sks = playerSkills(p);
    const hpR = me.hp / me.max;
    const afford = s => s.cost <= me.en || me.fx.free;
    const heals = sks.filter(s => s.heal && s.kind !== "attack" && afford(s));
    if (hpR < 0.38) {
      const pills = healItems(p);
      if (heals.length && U.random() < 0.6) return { type: "skill", id: heals[0].id };
      if (pills.length) return { type: "item", id: pills[0].id };
      if (heals.length) return { type: "skill", id: heals[0].id };
      if (hpR < 0.22 && b.spec.canFlee && fleeChance(p) > 0.45 && foe.hp / foe.max > 0.3) return { type: "flee" };
      if (!me.fx.guard && !me.fx.dodge && !me.fx.shield) { const g = sks.find(s => s.kind === "guard" && afford(s)); if (g) return { type: "skill", id: g.id }; return { type: "defend" }; }
    }
    const atk = sks.filter(s => s.kind === "attack" && afford(s)).sort((x, y) => y.score - x.score)[0];
    const other = sks.filter(s => s.kind !== "attack" && afford(s)).map(s => ({ s, v: usefulNow(s, me, foe, hpR) })).filter(x => x.v > 0).sort((x, y) => y.v - x.v)[0];
    if (me.en < me.enMax * 0.25) { const f = sks.find(s => s.kind === "focus"); if (f && (!atk || me.en < 6)) return { type: "skill", id: f.id }; }
    if (other && (other.v >= 1.6 || !atk) && U.random() < 0.85) return { type: "skill", id: other.s.id };
    if (atk) return { type: "skill", id: atk.id };
    if (other) return { type: "skill", id: other.s.id };
    const f = sks.find(s => s.kind === "focus");
    if (f && me.en < me.enMax * 0.5) return { type: "skill", id: f.id };
    return { type: "strike" };
  }

  // The player acts, then the enemy answers. Handles the end of the fight.
  function act(p, action) {
    const b = p.battle;
    if (!b || b.over) return;
    if (action.type === "flee") {
      if (!b.spec.canFlee) { line(b, "There is no way to run."); }
      else if (U.random() < fleeChance(p)) { line(b, "You break away and run!"); return end(p, "flee"); }
      else line(b, "You try to run, but " + b.foe.name + " cuts you off!");
    } else doAction(p, "me", action);
    if (b.foe.hp > 0 && b.me.hp > 0 && b.me.fx.haste && U.random() < b.me.fx.haste.chance) { line(b, "Quickened, you strike again."); doAction(p, "me", { type: "strike" }); }
    if (b.foe.hp <= 0) return end(p, "win");
    if (b.me.hp <= 0) return end(p, "lose");
    doAction(p, "foe", foeChoice(p));
    if (b.me.hp <= 0) return end(p, "lose");
    if (b.foe.hp <= 0) return end(p, "win");
    const sm = G.strategies.mods(p, b);
    tick(b, b.me, "You", { en: sm.regen, heal: sm.heal }); tick(b, b.foe, b.foe.name, { en: -sm.foeEn });
    if (b.foe.hp <= 0) return end(p, "win");
    if (b.me.hp <= 0) return end(p, "lose");
    b.turn++;
    if (b.turn > cfg().turnLimit) { line(b, "Both of you are spent. The fight ends in a draw and you part ways."); end(p, "flee"); }
  }

  function auto(p) {
    let n = 0;
    while (p.battle && !p.battle.over && n++ < 200) act(p, autoChoice(p));
  }

  function end(p, result) {
    const b = p.battle;
    b.over = result;
    G.engine.finishBattle(p, result, b);
  }

  G.battle = { skillTip, skillOf, RIDER_IDS, FOE_RIDERS, magOf, start, act, auto, autoChoice, skillsFor, healItems, fleeChance, enemyDef, foeDefOf, scaleOf, maxHpOf, PENDING };
})();
