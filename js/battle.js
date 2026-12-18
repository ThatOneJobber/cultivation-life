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

  const scaleOf = realm => {
    const oldScale = 1 + cfg().realmScale * realm;
    const oldHp = cfg().hpBase + cfg().hpPerRealm * realm;
    const hp = G.stats ? G.stats.realmBaseHp(realm) : oldHp;
    return oldScale * (hp / Math.max(1, oldHp));
  };
  const maxHpOf = (realm, mult) => Math.round((G.stats ? G.stats.realmBaseHp(realm) : (cfg().hpBase + cfg().hpPerRealm * realm)) * (mult || 1));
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
    free: o => { o.free = true; return "your next skill costs nothing"; },
    summon: (o, m) => { o.summon = { pct: 0.45 + 0.12 * m, turns: 3 }; return "summons an allied spirit for 3 turns"; },
    summon_hero: (o, m) => { o.summon_hero = { pct: 0.75 + 0.2 * m, turns: 3 }; return "summons a past hero echo for 3 turns"; },
    prohibit: (o, m) => { o.prohibit = { turns: m > 1.5 ? 3 : 2, strip: m > 1.7 }; return "seals the foe's manual powers and strips active buffs"; },
    illusion: (o, m) => { o.illusion = { layers: Math.max(1, Math.min(4, Math.round(m * 1.4))), mult: 0.45 + 0.2 * m }; return "pulls the foe into a layered virtual world"; },
    armory: (o, m) => { o.armory = 0.25 + 0.1 * m; o.pierce = true; return "unleashes stored weapons and spells through guard"; }
  };
  const RIDER_IDS = Object.keys(R);
  const FOE_RIDERS = ["mark", "silence", "sunder", "hex"];
  // Cost of carrying a rider, in energy.
  const RIDER_COST = { flurry: 3, execute: 2, recoil: 0, opener: 1, desperate: 1, free: -2, charge: 1, haste: 2, absorb: 1, riposte: 1, reflect: 1, summon: 2, summon_hero: 3, prohibit: 2, illusion: 2, armory: 1 };
  const magOf = (rank, g) => (0.8 + 0.14 * ((rank || 1) - 1)) * (1 + 0.1 * (g - 1));

  function skillOf(d, s, realm) {
    const c = cfg(), g = d.grade, mag = 1 + (g - 1) * 0.25, S = scaleOf(realm);
    const o = { id: d.id, name: d.name, manual: d.manualName || (d.kind ? d.name : ""), type: d.type, sub: d.sub, grade: g, rank: d.rank || 0, cost: c.skill.costBase + c.skill.costPerGrade * g, fx: d.fx || [] };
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
    const out = G.paths.battleDefs(p).map(b => skillOf(b.def, b.scale, p.realm)).filter(s => !off.includes(s.id));
    if (G.lifestyles && G.lifestyles.enabled()) {
      const lr = G.lifestyles.riders(p), sfx = G.data.skillfx && G.data.skillfx.effects;
      if (lr.length && sfx) {
        const mag = magOf(G.lifestyles.tier(p) * 2, 2);
        lr.forEach(r => {
          const defR = sfx[r];
          if (!defR || !R[r]) return;
          const sk = out.find(s => (!s.fx || !s.fx.includes(r)) && defR.roles.includes(s.type));
          if (sk) {
            sk.fx = (sk.fx || []).concat([r]);
            const ph = R[r](sk, mag * 0.75);
            if (ph) sk.tip = (sk.tip ? sk.tip + "; " : "") + ph;
          }
        });
      }
    }
    return out;
  }

  function foeSkills(def, realm, prohibited) {
    const out = [];
    if (!prohibited) (def.methods || []).forEach(id => { const d = G.paths.def(id); if (d) out.push(skillOf(d, cfg().foeMastery, realm)); });
    (def.moves || []).forEach(m => out.push({ id: "move:" + m.name, name: m.name, kind: m.kind || "attack", type: "move", sub: "natural", grade: 1, cost: m.cost || 0,
      base: (m.mult || 1) * cfg().strike * scaleOf(realm), tip: "", pierce: !!m.pierce, stun: m.stun || 0, crit: m.crit || 0, heal: m.heal || 0,
      buff: m.buff, curse: m.curse, guard: m.guard, dodge: m.dodge, shield: m.shield ? Math.round(m.shield * scaleOf(realm)) : 0, en: m.en || 0 }));
    if (!out.some(s => s.cost === 0 && s.kind === "attack")) out.push({ id: "move:strike", name: "attacks", kind: "attack", type: "move", sub: "natural", grade: 1, cost: 0, base: cfg().strike * scaleOf(realm), tip: "" });
    return out;
  }

  /* ---------- starting a fight ---------- */
  function newFx() { return {}; }

  const r1 = x => Math.round(x * 10) / 10;
  const alignOf = p => {
    const sc = p.sect && G.sects ? G.sects.def(p.sect) : null;
    if (sc && sc.alignment === "demonic") return "demonic";
    if (sc && (sc.alignment === "righteous" || sc.alignment === "alchemy")) return "orthodox";
    return "rogue";
  };
  const atkOf = (c, fx) => r1((c.atk || 0) * ((fx && fx.buff ? fx.buff.mult : 1)) * ((fx && fx.curse ? fx.curse.mult : 1)));
  function fxSnap(c) {
    const out = [], fx = c.fx || {};
    if (fx.buff) out.push(["buff", fx.buff.turns, 0]);
    if (fx.guard) out.push(["guard", fx.guard.turns, 0]);
    if (fx.dodge) out.push(["dodge", fx.dodge.turns, 0]);
    if (fx.shield) out.push(["shield", Math.round(fx.shield), 0]);
    if (fx.reflect) out.push(["reflect", fx.reflect.turns, 0]);
    if (fx.riposte) out.push(["riposte", fx.riposte.turns, 0]);
    if (fx.absorb) out.push(["absorb", fx.absorb.turns, 0]);
    if (fx.regen) out.push(["regen", fx.regen.turns, 0]);
    if (fx.haste) out.push(["haste", fx.haste.turns, 0]);
    if (fx.fortune) out.push(["fortune", fx.fortune.turns, 0]);
    if (fx.stunImmune) out.push(["stoneskin", fx.stunImmune.turns, 0]);
    if (fx.charge) out.push(["charge", 1, 0]);
    if (fx.free) out.push(["free", 1, 0]);
    if (fx.revive) out.push(["revive", 1, 0]);
    if (fx.summons && fx.summons.length) out.push(["summon", fx.summons.length, 0]);
    if (fx.dots) fx.dots.forEach(d => out.push([d.k, d.turns, 1]));
    if (fx.curse) out.push(["hex", fx.curse.turns, 1]);
    if (fx.mark) out.push(["mark", fx.mark.turns, 1]);
    if (fx.armorbreak) out.push(["sunder", fx.armorbreak.turns, 1]);
    if (fx.silence) out.push(["silence", fx.silence.turns, 1]);
    if (fx.stun) out.push(["stun", 1, 1]);
    if (fx.prohibit) out.push(["prohibit", fx.prohibit.turns, 1]);
    if (fx.hegemony) out.push(["prohibit", 1, 1]);
    return out;
  }
  const poseOf = sk => !sk ? "atk" : sk.kind === "attack" ? "atk" : sk.kind === "guard" ? "guard" : (sk.kind === "heal" || sk.kind === "focus") ? "channel" : "cast";
  function rec(b, kind, o) {
    const rp = b && b.replay;
    if (!rp) return;
    if (kind !== "end" && rp.ev.length >= 79) return;
    o = o || {};
    const me = b.me, foe = b.foe;
    const f = {
      k: kind,
      t: b.turn,
      w: o.w || 0,
      mH: Math.max(0, r1(me.hp)), mM: r1(me.max), mE: Math.max(0, Math.round(me.en)),
      mA: r1(atkOf(me, me.fx) - (me.atk || 0)), mX: fxSnap(me),
      fH: Math.max(0, r1(foe.hp)), fM: r1(foe.max), fE: Math.max(0, Math.round(foe.en)),
      fA: r1(atkOf(foe, foe.fx) - (foe.atk || 0)), fX: fxSnap(foe)
    };
    if (o.mn) {
      rp.mns = rp.mns || [];
      let mi = rp.mns.indexOf(o.mn);
      if (mi < 0) { mi = rp.mns.length; rp.mns.push(o.mn); }
      f.mi = mi;
    }
    if (o.s) f.s = o.s;
    if (o.st) f.st = o.st;
    if (o.fx && o.fx.length) f.fx = o.fx.slice(0, 3);
    if (o.n !== undefined) f.n = r1(o.n);
    if (o.c) f.c = 1;
    if (o.b) f.b = 1;
    if (o.d) f.d = 1;
    if (me.fx.summons && me.fx.summons.length) f.mS = me.fx.summons.map(x => [x.name, x.hero ? 1 : 0]);
    if (kind === "end" && rp.ev.length >= 80) rp.ev[79] = f;
    else rp.ev.push(f);
  }

  function start(p, spec, ctxInfo) {
    const def = pickEnemy(p, spec.enemy);
    if (!def) return false;
    const c = cfg();
    const er = Math.max(0, Math.min(G.data.realms.length - 1, (spec.relative ? p.realm : def.realm) + (spec.realm || 0)));
    const health = G.stats ? G.stats.hpPct(p) : p.stats.health;
    const heg = G.paths && G.paths.has(p, "imperial_hegemony") && !G.paths.isPowerSuppressed(p);
    const myMax = Math.round((G.stats ? G.stats.maxHearts(p) : maxHpOf(p.realm, 1)) * (heg ? 1.2 : 1));
    const myHp = Math.max(1, Math.round(myMax * (c.healthFloor + (1 - c.healthFloor) * health / 100)));
    const myEn = maxEnOf(p.realm, G.cond.value(p, "intelligence"));
    const foeMax = maxHpOf(er, def.hp);
    const foeEn = maxEnOf(er, 30);
    p.battle = {
      spec: { lethal: !!spec.lethal, canFlee: spec.canFlee !== false, win: spec.win || null, lose: spec.lose || null, flee: spec.flee || null },
      foe: { id: def.id, def: def.npc ? def : undefined, name: def.name, kind: def.kind || "beast", realm: er, hp: foeMax, max: foeMax, en: foeEn, enMax: foeEn, fx: newFx() },
      me: { realm: p.realm, hp: myHp, max: myMax, startHp: myHp, startHealth: p.stats.health, hpScale: G.stats ? G.stats.hpScale(p) : 1, en: myEn, enMax: myEn, fx: newFx() },
      turn: 1, over: null, log: [(def.intro || def.name + " stands in your way.")]
    };
    const b = p.battle;
    const suppressed = G.paths && G.paths.isPowerSuppressed(p);
    if (suppressed) {
      b.foe.fx.prohibit = { turns: 99, strip: G.paths.tierOf(p, "prohibition_land") >= 9 };
      b.log.push("Prohibition Land silences all foreign cultivation manuals on the field.");
    } else if (heg) {
      b.foe.fx.hegemony = 0.9;
      b.log.push("Imperial Hegemony Domain descends: " + def.name + "'s combat stats are suppressed by 90%!");
    }
    const mi = meInfo(p);
    const meAtkSkills = playerSkills(p).filter(s => s.kind === "attack");
    const meTopBase = Math.max(c.strike * scaleOf(p.realm), ...meAtkSkills.map(s => s.base * (s.hits || 1) * (s.hitMult || 1)));
    b.me.atk = r1(meTopBase * (1 + Math.min(mi.power || 0, c.powerCap) / c.powerDiv) * (mi.dmgMult || 1));

    const fiRaw = { power: def.power || 0, dmgMult: (def.dmg || 1) * (1 + G.strategies.mods(p, b).foeDmg) };
    const fiCur = foeInfo(b, def, p);
    const foeAtkSkills = foeSkills(def, er, !!b.foe.fx.prohibit).filter(s => s.kind === "attack");
    const foeTopBase = Math.max(c.strike * scaleOf(er), ...foeAtkSkills.map(s => s.base * (s.hits || 1) * (s.hitMult || 1)));
    b.foe.atk = r1(foeTopBase * (1 + Math.min(fiCur.power || 0, c.powerCap) / c.powerDiv) * (fiCur.dmgMult || 1));
    const foeRawAtk = r1(foeTopBase * (1 + Math.min(fiRaw.power || 0, c.powerCap) / c.powerDiv) * (fiRaw.dmgMult || 1));
    const beasts = (G.paths && G.paths.has(p, "beast_tamer") && !suppressed && p.tamedBeasts && p.tamedBeasts.length) ? p.tamedBeasts.slice(0, 3) : [];
    if (beasts.length) {
      b.log.push("Your beast soldiers join the fray: " + beasts.map(x => x.name).join(", ") + ".");
    }
    const eq = G.strategies.equipped(p);
    if (eq.length) b.log.push("Strategy: " + eq.map(id => G.strategies.def(id).name).join(", ") + ".");

    const raidDef = p.raid && G.raids ? G.raids.def(p.raid.id) : null;
    const npcObj = def.npc && G.people ? (def.id_npc ? G.people.get(p, def.id_npc) : (spec.enemy && spec.enemy.cast && G.people.castNpc ? G.people.castNpc(p, spec.enemy.cast === "foe" ? p.castFoe : spec.enemy.cast) : null)) : null;
    const atkMan = meAtkSkills[0] || null;
    const isBoss = !!((ctxInfo && ctxInfo.floorType === "boss") || er >= 6 || ["wild_boar", "chaos_behemoth", "dragon_spawn", "ancient_sovereign", "heretic_patriarch", "demonic_elder", "sword_hermit", "illusion_sovereign", "heart_demon", "blood_wraith", "formation_guardian", "stone_giant", "bandit_chief", "ice_qilin", "void_roc", "moon_fox_matriarch"].includes(def.id));
    b.replay = {
      v: 1,
      ctx: {
        src: (ctxInfo && ctxInfo.src) || (p.raid ? "raid" : "event"),
        id: (ctxInfo && ctxInfo.id) || (p.raid ? p.raid.id : ""),
        floor: (ctxInfo && ctxInfo.floor) || (p.raid ? p.raid.floor : 0),
        floorType: (ctxInfo && ctxInfo.floorType) || "",
        raid: p.raid ? p.raid.id : null,
        world: !!(raidDef && raidDef.world),
        sect: p.sect || null,
        kind: def.kind || "beast",
        enemyId: def.id || "",
        lethal: !!spec.lethal,
        age: p.age || 0,
        ctxId: (ctxInfo && ctxInfo.id) || (p.raid ? p.raid.id : "")
      },
      me: {
        name: p.name, realm: p.realm, align: alignOf(p),
        gender: p.gender || "male", root: p.root || 0, bg: p.background || "commoner",
        restored: !!p.bodyRestored, age: p.age || 0, sect: p.sect || null,
        equip: {
          w: (p.equip && p.equip.weapon) || null,
          a: (p.equip && p.equip.armor) || null,
          h: (p.equip && p.equip.helm) || null
        },
        atkSub: atkMan ? atkMan.sub : "strike",
        atk: b.me.atk, hp: myHp, max: myMax, en: myEn, enMax: myEn
      },
      foe: {
        name: def.name, id: def.id || "", kind: def.kind || "beast", realm: er,
        methods: (def.methods || []).slice(0, 3),
        boss: isBoss,
        staticId: npcObj ? (npcObj.staticId || null) : null,
        npcGender: npcObj ? (npcObj.gender || null) : null,
        npcAge: npcObj ? npcObj.age : null,
        npcSect: npcObj ? (npcObj.sect || npcObj.faction || null) : null,
        npcRel: npcObj ? (npcObj.rel || null) : null,
        atk: b.foe.atk, atkDelta: heg ? r1(b.foe.atk - foeRawAtk) : 0, hp: foeMax, max: foeMax, en: foeEn, enMax: foeEn
      },
      beasts: beasts.map(x => x.name),
      ev: []
    };
    if (suppressed || heg) rec(b, "prohibit", { w: 0, s: suppressed ? "Prohibition Land" : "Imperial Hegemony", fx: ["prohibit"] });
    if (beasts.length) rec(b, "summon", { w: 0, s: beasts[0].name, fx: ["summon"] });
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
    const c = cfg(), wIdx = who === "me" ? 0 : 1, tIdx = 1 - wIdx;
    const skName = sk ? sk.name : "Strike", skMn = sk && sk.manual ? sk.manual : "", skSt = poseOf(sk), skFx = sk && sk.fx ? sk.fx : [];
    const dodge = t.fx.dodge;
    if (!dodge && tInfo.dodgeAdd && U.random() < tInfo.dodgeAdd) { line(b, tInfo.name + " read the blow and slip away."); rec(b, "dodge", { w: wIdx, mn: skMn, s: skName, st: skSt, fx: skFx }); return 0; }
    if (dodge && U.random() < dodge.chance) { line(b, tInfo.name + " slips away from " + (sk ? sk.name : "the blow") + "."); rec(b, "dodge", { w: wIdx, mn: skMn, s: skName, st: skSt, fx: skFx }); return 0; }
    let dmg = base * (1 + Math.min(aInfo.power, c.powerCap) / c.powerDiv) * (0.9 + U.random() * 0.2);
    if (a.fx.buff) dmg *= a.fx.buff.mult;
    if (a.fx.curse) dmg *= a.fx.curse.mult;
    if (sk) {
      if (a.fx.charge && sk.kind === "attack") { dmg *= a.fx.charge.mult; delete a.fx.charge; }
      if (sk.rage) dmg *= 1 + sk.rage;
      if (sk.opener && (b.turn === 1 || t.hp >= t.max)) dmg *= 1 + sk.opener;
      if (sk.execute && t.hp / t.max < 0.35) dmg *= 1 + sk.execute;
      if (sk.desperate) dmg *= 1 + sk.desperate * (1 - Math.max(0, a.hp) / a.max);
      if (sk.armory) dmg *= 1 + sk.armory;
      if (sk.illusion) dmg *= 1 + sk.illusion.mult;
    }
    if (t.fx.mark) dmg *= t.fx.mark.mult;
    const critP = c.crit.base + Math.min(0.45, aInfo.luck * c.crit.luck) + (sk && sk.crit ? sk.crit : 0) + (aInfo.critAdd || 0) + (a.fx.fortune ? a.fx.fortune.crit : 0);
    let crit = false;
    if (U.random() < critP) { dmg *= c.crit.mult; crit = true; }
    let red = 0;
    if (!(sk && sk.pierce)) {
      red = Math.min(0.8, Math.max(0, tInfo.guard + (t.fx.guard ? t.fx.guard.pct : 0) - (t.fx.armorbreak ? t.fx.armorbreak.pct : 0)));
      dmg *= 1 - red;
    }
    dmg = Math.max(1, Math.round(dmg * (aInfo.dmgMult || 1)));
    let ab = 0;
    if (t.fx.shield) { ab = Math.min(t.fx.shield, dmg); t.fx.shield -= ab; dmg -= ab; if (!t.fx.shield) delete t.fx.shield; }
    t.hp -= dmg;
    const me = aInfo.name === "You";
    const act = sk && (sk.type !== "move" || !/^[a-z]/.test(sk.name)) ? (me ? "use " : "uses ") + sk.name : sk ? sk.name : me ? "strike" : "strikes";
    line(b, aInfo.name + " " + act + (crit ? " (critical!)" : "") + ": " + dmg + " damage.");
    if (ab > 0 && dmg === 0) rec(b, "block", { w: wIdx, mn: skMn, s: skName, st: skSt, fx: skFx, n: ab });
    else rec(b, "atk", { w: wIdx, mn: skMn, s: skName, st: skSt, fx: skFx, n: dmg, c: crit ? 1 : 0, b: (ab > 0 || red >= 0.35) ? 1 : 0 });
    if (dmg > 0) {
      if (t.fx.reflect) { const r = Math.max(1, Math.round(dmg * t.fx.reflect.pct)); a.hp -= r; line(b, r + " damage is thrown back at " + aInfo.name.replace("You", "you") + "."); rec(b, "atk", { w: tIdx, s: "Reflect", fx: ["reflect"], n: r }); }
      if (t.fx.absorb) t.en = Math.min(t.enMax, t.en + Math.round(dmg * t.fx.absorb.pct * 0.5));
      if (t.fx.riposte && t.hp > 0 && a.hp > 0) { const r = Math.max(1, Math.round(basicOf(b, t, tInfo) * t.fx.riposte.pct)); a.hp -= r; line(b, tInfo.name + " answers with a counter-strike: " + r + " damage."); rec(b, "atk", { w: tIdx, s: "Riposte", fx: ["riposte"], n: r }); }
    }
    if (t.hp <= 0 && t.fx.revive) { t.hp = Math.round(t.max * t.fx.revive); delete t.fx.revive; line(b, tInfo.name + " rises again from the brink!"); rec(b, "revive", { w: tIdx, s: "Rebirth", fx: ["regen"], n: t.hp }); }
    return dmg;
  }

  // What follows a landed attack: wounds, stuns, theft of life, curses.
  function afterHit(b, a, t, aInfo, tInfo, sk, total) {
    const wIdx = a === b.me ? 0 : 1;
    if (sk.stun && U.random() < sk.stun && !t.fx.stunImmune && t.hp > 0) { t.fx.stun = 1; line(b, tInfo.name + " is stunned!"); rec(b, "status", { w: wIdx, s: "Stun", fx: ["stun"], d: 1 }); }
    if (sk.drain) t.en = Math.max(0, t.en - sk.drain);
    const dm = (aInfo.dmgMult || 1) * (1 + Math.min(aInfo.power, cfg().powerCap) / cfg().powerDiv);
    if (t.hp > 0) ["bleed", "burn", "poison"].forEach(k => { if (sk[k]) { addDot(t, k, Math.max(1, Math.round(sk.base * sk[k].pct * dm)), sk[k].turns); line(b, tInfo.name + (k === "bleed" ? " is bleeding." : k === "burn" ? " is burning." : " is poisoned.")); rec(b, "status", { w: wIdx, s: k, fx: [k], d: 1 }); } });
    if (sk.lifesteal) { const h = Math.max(1, Math.round(total * sk.lifesteal)); a.hp = Math.min(a.max, a.hp + h); line(b, aInfo.name + (aInfo.name === "You" ? " drink in " : " drinks in ") + h + " health."); rec(b, "heal", { w: wIdx, s: "Lifesteal", fx: ["lifesteal"], n: h }); }
    if (sk.recoil) { const r = Math.max(1, Math.round(total * sk.recoil)); a.hp = Math.max(1, a.hp - r); line(b, "The reckless blow costs " + aInfo.name.replace("You", "you") + " " + r + " health."); rec(b, "dot", { w: 1 - wIdx, s: "Recoil", fx: ["recoil"], n: r }); }
    if (sk.armorbreak && t.hp > 0) { t.fx.armorbreak = { pct: sk.armorbreak.pct, turns: sk.armorbreak.turns }; line(b, tInfo.name + "'s guard cracks."); rec(b, "status", { w: wIdx, s: "Sunder", fx: ["sunder"], d: 1 }); }
    if (sk.mark && t.hp > 0) { t.fx.mark = { mult: sk.mark.mult, turns: sk.mark.turns }; line(b, tInfo.name + " is marked."); rec(b, "status", { w: wIdx, s: "Marked", fx: ["mark"], d: 1 }); }
    if (sk.silence && t.hp > 0) { t.fx.silence = { turns: sk.silence.turns }; line(b, tInfo.name + "'s skills are sealed."); rec(b, "status", { w: wIdx, s: "Silence", fx: ["silence"], d: 1 }); }
    if (sk.curse && t.hp > 0) { t.fx.curse = { mult: sk.curse.mult, turns: sk.curse.turns }; line(b, tInfo.name + " is weakened."); rec(b, "status", { w: wIdx, s: "Weakened", fx: ["hex"], d: 1 }); }
    if (sk.illusion && t.hp > 0) {
      const layers = sk.illusion.layers || 1;
      t.fx.curse = { mult: Math.max(0.45, 0.8 - 0.08 * layers), turns: 2 };
      const collapse = layers >= 2 && t.hp / t.max < 0.22 + 0.08 * layers && (tInfo.luck || 15) < 70 && U.chance(0.4);
      if (collapse) { t.hp = 0; line(b, tInfo.name + " cannot distinguish reality across " + layers + " nested worlds and perishes inside the fantasy!"); }
      else line(b, tInfo.name + " is pulled into " + layers + " layer" + (layers > 1 ? "s" : "") + " of false reality.");
      rec(b, "illusion", { w: wIdx, s: sk.name, fx: ["illusion"], n: layers, d: 1 });
    }
    if (sk.prohibit && t.hp > 0) {
      t.fx.prohibit = { turns: sk.prohibit.turns, strip: sk.prohibit.strip };
      ["buff", "guard", "dodge", "shield", "reflect", "riposte", "absorb", "haste", "fortune", "hegemony"].forEach(k => delete t.fx[k]);
      line(b, tInfo.name + "'s manual powers are prohibited and active buffs stripped!");
      rec(b, "prohibit", { w: wIdx, s: sk.name, fx: ["prohibit"], d: 1 });
    }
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
    const c = a, wIdx = a === b.me ? 0 : 1, fx = sk.fx || [], skMn = sk.manual || "", skSt = poseOf(sk);
    let didSup = false;
    if (sk.cleanse) { delete c.fx.dots; ["curse", "mark", "armorbreak", "silence", "stun"].forEach(k => delete c.fx[k]); line(b, aInfo.name + " purge" + (aInfo.name === "You" ? "" : "s") + " every lingering ill."); }
    if (!fromAttack || sk.kind !== "attack") {
      if (sk.heal) { const h = Math.round(c.max * sk.heal); c.hp = Math.min(c.max, c.hp + h); line(b, aInfo.name + " recovers " + h + " health."); rec(b, "heal", { w: wIdx, mn: skMn, s: sk.name, st: skSt, fx, n: h }); didSup = true; }
      if (sk.enPct) { const e = Math.round(c.enMax * sk.enPct); c.en = Math.min(c.enMax, c.en + e); line(b, aInfo.name + " gathers " + e + " energy."); }
      if (sk.en) c.en = Math.min(c.enMax, c.en + sk.en);
      if (sk.guard) { if (!c.fx.guard || c.fx.guard.pct < sk.guard.pct) c.fx.guard = { pct: sk.guard.pct, turns: sk.guard.turns }; line(b, aInfo.name + " braces."); }
      if (sk.dodge) { c.fx.dodge = { chance: sk.dodge.chance, turns: sk.dodge.turns }; line(b, aInfo.name + " becomes hard to hit."); }
      if (sk.shield) { c.fx.shield = (c.fx.shield || 0) + sk.shield; line(b, aInfo.name + " raises a shield (" + sk.shield + ")."); rec(b, "shield", { w: wIdx, mn: skMn, s: sk.name, st: skSt, fx, n: sk.shield }); didSup = true; }
      if (sk.buff) { c.fx.buff = { mult: sk.buff.mult, turns: sk.buff.turns }; line(b, aInfo.name + " grows stronger."); }
      if (sk.curse) { t.fx.curse = { mult: sk.curse.mult, turns: sk.curse.turns }; line(b, tInfo.name + " is weakened."); }
      if (sk.mark) { t.fx.mark = { mult: sk.mark.mult, turns: sk.mark.turns }; line(b, tInfo.name + " is marked."); }
      if (sk.silence) { t.fx.silence = { turns: sk.silence.turns }; line(b, tInfo.name + "'s skills are sealed."); }
      if (sk.armorbreak) { t.fx.armorbreak = { pct: sk.armorbreak.pct, turns: sk.armorbreak.turns }; line(b, tInfo.name + "'s guard cracks."); }
      if (sk.prohibit) { t.fx.prohibit = { turns: sk.prohibit.turns, strip: sk.prohibit.strip }; ["buff", "guard", "dodge", "shield", "reflect", "riposte", "absorb", "haste", "fortune", "hegemony"].forEach(k => delete t.fx[k]); line(b, tInfo.name + "'s manual powers are prohibited and buffs stripped!"); rec(b, "prohibit", { w: wIdx, mn: skMn, s: sk.name, st: skSt, fx: ["prohibit"], d: 1 }); didSup = true; }
      if (sk.illusion) {
        const layers = sk.illusion.layers || 1, mdmg = Math.max(4, Math.round(basicOf(b, a, aInfo) * (0.7 + 0.35 * layers)));
        t.hp -= mdmg; t.fx.curse = { mult: Math.max(0.45, 0.8 - 0.08 * layers), turns: 2 };
        line(b, aInfo.name + " pulls " + tInfo.name + " into " + layers + " nested fantasy world" + (layers > 1 ? "s" : "") + " (" + mdmg + " mental damage).");
        rec(b, "illusion", { w: wIdx, mn: skMn, s: sk.name, st: skSt, fx: ["illusion"], n: mdmg, d: 1 }); didSup = true;
      }
    } else if (sk.enPct) { c.en = Math.min(c.enMax, c.en + Math.round(c.enMax * sk.enPct)); }
    if (sk.summon) { c.fx.summons = (c.fx.summons || []).slice(-2).concat([{ name: "Bound Spirit", pct: sk.summon.pct, turns: sk.summon.turns }]); line(b, aInfo.name + " summon" + (aInfo.name === "You" ? "" : "s") + " a Bound Spirit."); rec(b, "summon", { w: wIdx, mn: skMn, s: "Bound Spirit", st: "channel", fx: ["summon"] }); didSup = true; }
    if (sk.summon_hero) {
      const hero = U.pick(["General Bai Qi", "Sword Ancestor Xuan", "Empress Wu", "Dragon-Slaying Marshal"]);
      c.fx.summons = (c.fx.summons || []).slice(-2).concat([{ name: hero, pct: sk.summon_hero.pct, turns: sk.summon_hero.turns, hero: true }]);
      line(b, aInfo.name + " summon" + (aInfo.name === "You" ? "" : "s") + " the past hero " + hero + "!");
      rec(b, "summon", { w: wIdx, mn: skMn, s: hero, st: "channel", fx: ["summon_hero"] }); didSup = true;
    }
    ["reflect", "riposte", "absorb", "regen", "haste", "fortune"].forEach(k => { if (sk[k]) c.fx[k] = Object.assign({}, sk[k]); });
    if (sk.reflect) line(b, aInfo.name + (aInfo.name === "You" ? " are wrapped" : " is wrapped") + " in a rebounding force.");
    if (sk.riposte) line(b, aInfo.name + " take" + (aInfo.name === "You" ? "" : "s") + " a counter-stance.");
    if (sk.absorb) line(b, aInfo.name + " open" + (aInfo.name === "You" ? "" : "s") + " to the incoming force.");
    if (sk.haste) line(b, aInfo.name + (aInfo.name === "You" ? " feel" : " feels") + " time slow down.");
    if (sk.stoneskin) c.fx.stunImmune = { turns: sk.stoneskin.turns };
    if (sk.charge) { c.fx.charge = { mult: sk.charge.mult }; line(b, aInfo.name + " gather" + (aInfo.name === "You" ? "" : "s") + " strength for the next blow."); }
    if (sk.free) c.fx.free = true;
    if (sk.revive) c.fx.revive = sk.revive;
    if (!fromAttack && !didSup) rec(b, "status", { w: wIdx, mn: skMn, s: sk.name, st: skSt, fx, d: (sk.curse || sk.mark || sk.silence || sk.armorbreak) ? 1 : 0 });
  }

  const meInfo = p => {
    const m = G.strategies.mods(p, p.battle);
    const prof = G.cond.value(p, "proficiency"), profMult = 1 + Math.min(0.45, Math.max(0, prof - 30) * 0.0005);
    const lsMult = (p.battle && G.lifestyles) ? G.lifestyles.battleDmgMult(p, p.battle) : 1;
    return { name: "You", power: G.items.mod(p, "power"), luck: G.cond.value(p, "luck"), guard: Math.max(0, Math.min(cfg().guardCap + 0.15, G.items.mod(p, "guard") * cfg().guardShare + m.guard)), dmgMult: (1 + m.dmg) * profMult * (p.bodyRestored ? 1.25 : 1) * lsMult, critAdd: m.crit, dodgeAdd: m.dodge };
  };
  const foeInfo = (b, def, p) => {
    const sup = b.foe.fx && b.foe.fx.hegemony ? (1 - b.foe.fx.hegemony) : 1;
    return { name: def.name, power: (def.power || 0) * sup, luck: (def.luck || 10) * sup, guard: (def.guard || 0) * sup, dmgMult: (def.dmg || 1) * sup * (1 + (p ? G.strategies.mods(p, b).foeDmg : 0)) };
  };

  const TIMED = ["guard", "dodge", "buff", "curse", "mark", "armorbreak", "silence", "reflect", "riposte", "absorb", "regen", "haste", "fortune", "stunImmune", "prohibit"];
  function tick(b, c, name, extra, opp, oppInfo, p) {
    const wIdx = c === b.me ? 0 : 1;
    if (extra) { c.en = Math.max(0, Math.min(c.enMax, c.en + (extra.en || 0))); if (extra.heal) c.hp = Math.min(c.max, c.hp + Math.round(c.max * extra.heal)); }
    if (c.fx.regen) { const h = Math.max(1, Math.round(c.max * c.fx.regen.pct)); c.hp = Math.min(c.max, c.hp + h); line(b, name + (name === "You" ? " mend " : " mends ") + h + " health."); rec(b, "heal", { w: wIdx, s: "Regen", fx: ["regen"], n: h }); }
    if (c.fx.summons && c.fx.summons.length && opp && opp.hp > 0) {
      const info = c === b.me && p ? meInfo(p) : foeInfo(b, foeDefOf(b), p);
      c.fx.summons.forEach(s => {
        if (opp.hp <= 0) return;
        const bp = (c === b.me && p && !s.hero && G.lifestyles) ? (1 + G.lifestyles.special(p, "beastPower")) : 1;
        let sdmg = Math.round(basicOf(b, c, info) * s.pct * (s.hero ? 1.2 : 1) * bp);
        if (!s.hero && oppInfo && oppInfo.guard) sdmg = Math.max(1, Math.round(sdmg * (1 - oppInfo.guard * 0.5)));
        opp.hp -= sdmg;
        line(b, s.name + " strikes " + (opp === b.me ? "you" : oppInfo.name) + " for " + sdmg + " damage.");
        s.turns--;
        rec(b, "atk", { w: wIdx, s: s.name, fx: [s.hero ? "summon_hero" : "summon"], n: sdmg });
      });
      const left = c.fx.summons.some(s => s.turns <= 0);
      c.fx.summons = c.fx.summons.filter(s => s.turns > 0);
      if (!c.fx.summons.length) delete c.fx.summons;
      if (left) rec(b, "summon", { w: wIdx, s: "Summon fades", fx: ["summon"] });
    }
    if (c === b.me && p && opp && opp.hp > 0 && G.paths && G.paths.has(p, "beast_tamer") && !G.paths.isPowerSuppressed(p) && !c.fx.prohibit && p.tamedBeasts && p.tamedBeasts.length) {
      const squad = p.tamedBeasts.slice(0, 3);
      const bdmg = Math.max(2, Math.round(squad.reduce((sum, x) => sum + (5 + x.realm * 6) * (x.dmg || 1) * (G.stats ? G.stats.realmBaseHp(x.realm) / 80 : 1), 0)));
      opp.hp -= bdmg;
      line(b, "Your beast soldiers (" + squad.map(x => x.name).join(", ") + ") strike for " + bdmg + " damage.");
      rec(b, "atk", { w: 0, s: squad[0].name, fx: ["summon"], n: bdmg });
    }
    if (c.fx.dots) {
      c.fx.dots.forEach(d => {
        c.hp -= d.dmg;
        const lbl = d.k === "bleed" ? "Bleeding" : d.k === "burn" ? "Flames" : "Poison";
        line(b, lbl + " cost" + (name === "You" ? "s you " : "s " + name + " ") + d.dmg + ".");
        rec(b, "dot", { w: 1 - wIdx, s: lbl, fx: [d.k], n: d.dmg, d: 1 });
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
    const b = p.battle, foeD = foeDefOf(b), wIdx = who === "me" ? 0 : 1;
    const a = who === "me" ? b.me : b.foe, t = who === "me" ? b.foe : b.me;
    const aInfo = who === "me" ? meInfo(p) : foeInfo(b, foeD, p), tInfo = who === "me" ? foeInfo(b, foeD, p) : meInfo(p);
    if (a.fx.stun) { delete a.fx.stun; line(b, aInfo.name + (who === "me" ? " are" : " is") + " stunned and lose" + (who === "me" ? "" : "s") + " the turn."); rec(b, "status", { w: 1 - wIdx, s: "Stunned", fx: ["stun"], d: 1 }); return; }
    const c = cfg();
    if (action.type === "defend") {
      a.fx.guard = { pct: c.defendReduce, turns: 1 }; a.en = Math.min(a.enMax, a.en + c.defendEnergy);
      line(b, aInfo.name + (who === "me" ? " guard" : " guards") + " and catch" + (who === "me" ? "" : "es") + " a breath.");
      rec(b, "shield", { w: wIdx, s: "Guard", fx: ["shield"], n: 0 }); return;
    }
    if (action.type === "item") {
      const d = G.items.def(action.id);
      if (!d || !d.use || !d.use.health || G.items.count(p, action.id) < 1) return;
      G.items.add(p, action.id, -1);
      const h = Math.round(a.max * Math.min(0.9, d.use.health / 100));
      a.hp = Math.min(a.max, a.hp + h); line(b, "You swallow a " + d.name + " and recover " + h + " health.");
      rec(b, "heal", { w: wIdx, s: d.name, fx: ["regen"], n: h }); return;
    }
    if (action.type === "skill" && a.fx.silence) { line(b, aInfo.name + (who === "me" ? " cannot call on your skills" : " cannot call on its skills") + "!"); action = { type: "strike" }; }
    if (action.type === "skill") {
      const sk = (who === "me" ? playerSkills(p) : foeSkills(foeD, b.foe.realm, !!b.foe.fx.prohibit)).find(s => s.id === action.id);
      if (sk) {
        const cost = a.fx.free ? 0 : sk.cost;
        if (a.en >= cost) {
          a.en -= cost; if (a.fx.free && sk.cost) delete a.fx.free;
          if (who === "foe" && sk.name === "Virtual Reality Layer" && !p.realityTrap && !b.me.fx.prohibit) {
            const resist = (G.cond.value(p, "intelligence") - 50) * 0.008 + (G.cond.value(p, "mind") - 40) * 0.004 + (G.paths && G.paths.has(p, "reality_master") ? 0.4 : 0);
            if (!U.chance(U.clamp(resist, 0.1, 0.85))) {
              const CLUES = [
                { kind: "root", text: "Your spiritual root reads strangely on your status...", log: "Your spiritual root feels oddly blurred when you try to sense it." },
                { kind: "karma", text: "Your Karma bar refuses to show a number...", log: "Nobody in the street casts a reflection in the puddle beside you." },
                { kind: "gold", text: "Your coin purse weighs nothing at all...", log: "The shadow of your hand falls toward the candle instead of away from it." }
              ];
              const clue = U.pick(CLUES);
              p.realityTrap = { foeName: foeD.name, foeId: foeD.id, foeRealm: b.foe.realm, turnsLeft: 4, clueKind: clue.kind, clueText: clue.text, clueLog: clue.log, active: true };
              line(b, foeD.name + " weaves a Virtual Reality Layer! Suddenly, your final strike cuts through effortlessly.");
              b.foe.hp = 0;
              rec(b, "illusion", { w: 1, s: sk.name, fx: ["illusion"], n: 1, d: 1 });
              return;
            }
          }
          if (sk.kind === "attack") useAttack(b, who, a, t, aInfo, tInfo, sk.base, sk);
          else applySupport(b, a, t, aInfo, tInfo, sk);
          return;
        }
      }
    }
    // basic strike (also the fallback when a skill is unaffordable)
    const sk = who === "foe" ? foeSkills(foeD, b.foe.realm, !!b.foe.fx.prohibit).find(s => s.cost === 0 && s.kind === "attack") : null;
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
    return U.clamp(c.fleeBase + Math.min(0.4, G.cond.value(p, "luck") * c.fleeLuck) - (b.foe.realm - p.realm) * c.fleePerRealmGap + G.strategies.mods(p, b).flee, 0.05, 0.95);
  }

  // The enemy decides what to do.
  function foeChoice(p) {
    const b = p.battle, def = foeDefOf(b), f = b.foe, sks = foeSkills(def, f.realm, !!f.fx.prohibit);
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
    if (s.summon && !(me.fx.summons && me.fx.summons.length >= 3)) v += 1.9;
    if (s.summon_hero && !(me.fx.summons && me.fx.summons.length >= 3)) v += 2.3;
    if (s.prohibit && !foe.fx.prohibit) v += 2.2;
    if (s.illusion && !foe.fx.curse) v += 2.1;
    if (s.armory) v += 1.7;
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
      else if (U.random() < fleeChance(p)) { line(b, "You break away and run!"); rec(b, "flee", { w: 0, s: "Fled" }); return end(p, "flee"); }
      else line(b, "You try to run, but " + b.foe.name + " cuts you off!");
    } else doAction(p, "me", action);
    if (b.foe.hp > 0 && b.me.hp > 0 && b.me.fx.haste && U.random() < b.me.fx.haste.chance) { line(b, "Quickened, you strike again."); doAction(p, "me", { type: "strike" }); }
    if (b.foe.hp <= 0) return end(p, "win");
    if (b.me.hp <= 0) return end(p, "lose");
    doAction(p, "foe", foeChoice(p));
    if (b.me.hp <= 0) return end(p, "lose");
    if (b.foe.hp <= 0) return end(p, "win");
    const sm = G.strategies.mods(p, b);
    tick(b, b.me, "You", { en: sm.regen, heal: sm.heal }, b.foe, foeInfo(b, foeDefOf(b), p), p);
    tick(b, b.foe, b.foe.name, { en: -sm.foeEn }, b.me, meInfo(p), p);
    if (b.foe.hp <= 0) return end(p, "win");
    if (b.me.hp <= 0) return end(p, "lose");
    b.turn++;
    if (b.turn > cfg().turnLimit) { b.draw = true; line(b, "Both of you are spent. The fight ends in a draw and you part ways."); rec(b, "flee", { w: 0, s: "Draw" }); end(p, "flee"); }
  }

  function auto(p) {
    let n = 0;
    while (p.battle && !p.battle.over && n++ < 200) act(p, autoChoice(p));
  }

  function end(p, result) {
    const b = p.battle;
    b.over = result;
    if (b.replay) {
      const rpRes = b.draw ? "draw" : result;
      b.replay.res = rpRes;
      rec(b, "end", { w: result === "win" ? 0 : 1, s: rpRes === "win" ? "VICTORY" : rpRes === "lose" ? "DEFEAT" : rpRes === "draw" ? "DRAW" : "ESCAPED" });
    }
    G.engine.finishBattle(p, result, b);
  }

  G.battle = { skillTip, skillOf, RIDER_IDS, FOE_RIDERS, magOf, start, act, auto, autoChoice, skillsFor, healItems, fleeChance, enemyDef, foeDefOf, scaleOf, maxHpOf, PENDING };
})();
