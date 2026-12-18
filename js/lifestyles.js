/* Emergent Lifestyles (data/lifestyles.json). No DOM access.
   Separate from Karma vows (meta.upgrades): a lifestyle forms gradually during a life
   from choices, manuals, sects, and activities, shifts slowly via yearly decay,
   embolds aligned actions, and turns against-the-grain rolls into high-risk/high-reward gambles. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const D = () => G.data.lifestyles;
  const cfg = () => (G.data.balance && G.data.balance.lifestyle) || { enabled: false };
  const enabled = () => !!(cfg() && cfg().enabled && D());

  let mapCache = null;
  function map() {
    const src = D();
    if (!mapCache || mapCache.src !== src) {
      mapCache = { src, map: {} };
      (src && src.lifestyles || []).forEach(l => (mapCache.map[l.id] = l));
    }
    return mapCache.map;
  }

  const TAGS = () => (D() && D().tags) || [];
  const all = () => (D() && D().lifestyles) || [];
  const def = id => (id && map()[id]) || null;
  const tierNames = () => (D() && D().tiers) || ["Unformed", "Leaning", "Committed", "Devoted"];

  function ensure(p) {
    if (!p.lifestyle || typeof p.lifestyle !== "object") {
      p.lifestyle = { lean: {}, main: null, tier: 0, shifts: [], defCount: 0, lastAge: p.age || 0, firstAge: {} };
    }
    const st = p.lifestyle;
    if (!st.lean || typeof st.lean !== "object") st.lean = {};
    if (!Array.isArray(st.shifts)) st.shifts = [];
    if (!st.firstAge || typeof st.firstAge !== "object") st.firstAge = {};
    if (!st.seenItems || typeof st.seenItems !== "object") st.seenItems = {};
    if (!st.itemYear || typeof st.itemYear !== "object") st.itemYear = { age: p.age || 0, amt: 0 };
    if (!(st.tier >= 0)) st.tier = 0;
    if (!(st.defCount >= 0)) st.defCount = 0;
    if (st.main && !def(st.main)) { st.main = null; st.tier = 0; }
    return st;
  }

  const main = p => { const st = ensure(p); return st.main ? def(st.main) : null; };
  const mainId = p => ensure(p).main || null;
  const tier = p => ensure(p).tier || 0;
  const tierName = p => tierNames()[tier(p)] || "Unformed";
  const is = (p, id) => { const st = ensure(p); return st.tier >= 1 && st.main === id; };

  function topLeans(p, n) {
    const st = ensure(p);
    return all()
      .map(l => ({ def: l, id: l.id, score: st.lean[l.id] || 0 }))
      .filter(x => x.score > 0.05)
      .sort((a, b) => b.score - a.score)
      .slice(0, n || 3);
  }

  function normalizeTags(raw) {
    const out = {};
    if (!raw) return out;
    if (Array.isArray(raw)) {
      raw.forEach(t => { if (typeof t === "string" && t) out[t] = (out[t] || 0) + 1; });
    } else if (typeof raw === "object") {
      Object.keys(raw).forEach(t => { if (Number.isFinite(raw[t]) && raw[t] !== 0) out[t] = raw[t]; });
    }
    return out;
  }

  function tierForScore(score) {
    const th = cfg().thresholds || [0, 12, 24, 40];
    let t = 0;
    for (let i = 1; i < th.length; i++) if (score >= th[i]) t = i;
    return t;
  }

  function recompute(p) {
    const st = ensure(p), c = cfg();
    const sorted = all().map(l => ({ id: l.id, v: st.lean[l.id] || 0 })).sort((a, b) => b.v - a.v);
    const top = sorted[0], curScore = st.main ? (st.lean[st.main] || 0) : 0;
    const th1 = (c.thresholds && c.thresholds[1]) || 12;
    const margin = c.leadMargin || 2;
    if (top && top.v >= th1) {
      if (!st.main || (top.id !== st.main && top.v >= curScore + margin)) st.main = top.id;
    } else if (st.main && curScore < th1 * 0.7) {
      st.main = null;
    }
    const oldTier = st.tier || 0;
    const activeScore = st.main ? (st.lean[st.main] || 0) : 0;
    st.tier = st.main ? tierForScore(activeScore) : 0;
    if (st.tier > 0) {
      for (let t = 1; t <= st.tier; t++) {
        if (st.firstAge[t] === undefined) st.firstAge[t] = p.age || 0;
      }
    }
    return { prevTier: oldTier, tier: st.tier, main: st.main };
  }

  // Computes alignment score of a style tag set against the player's formed lifestyle.
  // Returns { fit, aligned, opposed, tags } where fit === 0 when Unformed or neutral.
  function fit(p, styleRaw) {
    if (!enabled()) return { fit: 0, aligned: false, opposed: false, tags: {} };
    const st = ensure(p), d = main(p);
    const tags = normalizeTags(styleRaw);
    if (!d || st.tier < 1) return { fit: 0, aligned: false, opposed: false, tags };
    let score = 0;
    const keys = Object.keys(tags);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], av = d.affinity && d.affinity[k];
      if (av) score += tags[k] * av;
    }
    score = Math.round(score * 100) / 100;
    return { fit: score, aligned: score > 0, opposed: score < 0, tags };
  }

  let fitCache = { key: "", evId: null, list: [] };
  function eventFits(p, ev) {
    if (!ev || !Array.isArray(ev.choices)) return [];
    const st = ensure(p);
    const key = (ev.id || "") + "|" + (st.main || "") + "|" + st.tier + "|" + (enabled() ? 1 : 0);
    if (fitCache.key === key && fitCache.evId === ev.id) return fitCache.list;
    const list = ev.choices.map(c => fit(p, c && c.style));
    fitCache = { key, evId: ev.id, list };
    return list;
  }

  // Nudges leans for all lifestyles from a set of style tags (gradual: capped per action).
  function record(p, styleRaw, scale, reason) {
    if (!enabled()) return null;
    const tags = normalizeTags(styleRaw);
    const keys = Object.keys(tags);
    if (!keys.length) return null;
    const st = ensure(p), c = cfg();
    const base = (c.stepBase || 1.1) * (scale === undefined ? 1 : scale);
    const cap = c.stepMax || 3.5;
    let bestId = null, bestDelta = 0;
    all().forEach(l => {
      let sum = 0;
      for (let i = 0; i < keys.length; i++) {
        const av = l.affinity && l.affinity[keys[i]];
        if (av) sum += tags[keys[i]] * av;
      }
      if (!sum) return;
      const d = U.clamp(sum * base * 0.45, -cap * 0.5, cap);
      const next = Math.max(0, Math.round(((st.lean[l.id] || 0) + d) * 100) / 100);
      if (next > 0.05) st.lean[l.id] = next;
      else delete st.lean[l.id];
      if (d > bestDelta) { bestDelta = d; bestId = l.id; }
    });
    const res = recompute(p);
    if (reason && bestId && bestDelta >= 0.4) {
      st.shifts.push({ age: p.age || 0, tag: keys[0], id: bestId, delta: Math.round(bestDelta * 10) / 10, reason });
      if (st.shifts.length > 8) st.shifts.shift();
    }
    return res;
  }

  // Item lean (use/buy/equip): fires at most once per item ID and is capped per year to prevent spam farming.
  function recordItem(p, itemDef, kind, scale) {
    if (!enabled() || !itemDef || !itemDef.style) return null;
    const st = ensure(p), c = cfg();
    const key = (kind || "item") + ":" + (itemDef.id || itemDef.name || "");
    if (st.seenItems[key]) return null;
    const yrCap = c.itemYearMax !== undefined ? c.itemYearMax : 1.0;
    const age = p.age || 0;
    if (st.itemYear.age !== age) st.itemYear = { age, amt: 0 };
    if (st.itemYear.amt >= yrCap) return null;
    st.seenItems[key] = 1;
    const mult = Math.min(scale === undefined ? 0.45 : scale, Math.max(0.1, yrCap - st.itemYear.amt));
    st.itemYear.amt = Math.round((st.itemYear.amt + mult) * 100) / 100;
    return record(p, itemDef.style, mult, kind || "item");
  }

  function yearlyDecay(p) {
    if (!enabled()) return;
    const st = ensure(p), decay = cfg().decay !== undefined ? cfg().decay : 0.94;
    Object.keys(st.lean).forEach(id => {
      const nv = Math.round(st.lean[id] * decay * 100) / 100;
      if (nv >= 0.1) st.lean[id] = nv;
      else delete st.lean[id];
    });
    // Passive ongoing reinforcement from held sect & manuals
    if (p.sect && G.sects && G.sects.def(p.sect)) {
      const sc = G.sects.def(p.sect);
      if (sc.style) record(p, sc.style, 0.32);
      else if (sc.alignment === "righteous") record(p, { honor: 1, obedience: 0.5 }, 0.28);
      else if (sc.alignment === "demonic") record(p, { cruelty: 1, ambition: 0.6 }, 0.28);
    }
    G.paths && G.paths.held(p).forEach(e => {
      const md = G.paths.def(e.id);
      if (md && md.style) record(p, md.style, 0.22);
    });
    st.lastAge = p.age || 0;
    recompute(p);
  }

  function adjustChance(p, baseChance, fitInfo) {
    if (baseChance === undefined || !enabled() || !fitInfo || !fitInfo.fit) return baseChance;
    const t = tier(p), c = cfg();
    if (!t) return baseChance;
    if (fitInfo.aligned) {
      const add = (c.alignedChance && c.alignedChance[t]) || 0;
      return add ? U.clamp(baseChance + add, 0.05, 0.99) : baseChance;
    }
    if (fitInfo.opposed) {
      const d = main(p), mDefy = (d && d.defianceMult) || 1.4;
      const keepBase = c.opposedKeepBase !== undefined ? c.opposedKeepBase : 0.91;
      const keepTier = c.opposedKeepPerTier !== undefined ? c.opposedKeepPerTier : 0.045;
      const keepMin = c.opposedKeepMin !== undefined ? c.opposedKeepMin : 0.44;
      const keep = Math.max(keepMin, keepBase - keepTier * t - Math.max(0, mDefy - 1.35) * 0.30 * (t / 3));
      return U.clamp(baseChance * keep, 0.05, 0.99);
    }
    return baseChance;
  }

  function chanceMod(p, fitInfo) {
    if (!enabled() || !fitInfo || !fitInfo.fit || !tier(p)) return 0;
    return adjustChance(p, 0.5, fitInfo) - 0.5;
  }

  function defianceMultFor(p, fitInfo) {
    if (!enabled() || !fitInfo || !fitInfo.opposed) return 1;
    const t = tier(p), d = main(p);
    if (!t || !d) return 1;
    return Math.round((1 + ((d.defianceMult || 1.4) - 1) * (t / 3)) * 100) / 100;
  }

  function gainMultFor(p, fitInfo, isDefianceWin) {
    if (!enabled() || !fitInfo) return 1;
    const t = tier(p);
    if (!t) return 1;
    if (isDefianceWin && fitInfo.opposed) return defianceMultFor(p, fitInfo);
    if (fitInfo.aligned) return (cfg().alignedGain && cfg().alignedGain[t]) || 1;
    return 1;
  }

  // Stage 1b data-driven perk, market, and battle accessors (all values read from data/lifestyles.json).
  function activePerk(p) {
    if (!enabled()) return null;
    const d = main(p), t = tier(p);
    return (d && t >= 1 && d.perks && d.perks[String(t)]) || null;
  }
  function special(p, key) {
    const pk = activePerk(p);
    return (pk && pk.special && pk.special[key]) || 0;
  }
  function mod(p, key) {
    const pk = activePerk(p);
    if (!pk) return 0;
    let sum = (pk.mods && pk.mods[key]) || 0;
    if (key === "power" && pk.special && pk.special.goldToPower) {
      const cap = Math.round(3 + (p.realm || 0));
      sum += Math.min(cap, Math.floor((p.gold || 0) * pk.special.goldToPower));
    }
    return sum;
  }
  function riders(p) {
    const pk = activePerk(p);
    return (pk && Array.isArray(pk.riders)) ? pk.riders.slice() : [];
  }
  function buyPrice(p, basePrice) {
    if (!(basePrice > 0) || !enabled()) return basePrice;
    const disc = special(p, "shopDiscount");
    return disc ? Math.max(1, Math.round(basePrice * (1 - disc))) : basePrice;
  }
  function sellPrice(p, baseSell) {
    if (!(baseSell > 0) || !enabled()) return baseSell;
    const bonus = special(p, "sellMult");
    return bonus ? Math.round(baseSell * (1 + bonus)) : baseSell;
  }
  const masteryMult = p => 1 + special(p, "masteryMult");
  const meritMult = p => 1 + special(p, "meritMult");
  const seclusionMult = p => 1 + special(p, "seclusionMult");
  const refineBonus = p => special(p, "refineBonus");
  const breakFailMult = p => Math.max(0.25, 1 - special(p, "breakFailReduce"));
  const estateYieldMult = p => 1 + special(p, "estateYieldMult");
  const tameBonus = p => special(p, "tameBonus");
  const toxMult = p => Math.max(0.4, 1 - special(p, "toxReduce"));

  function battleDmgMult(p, b) {
    if (!enabled() || !b || !b.foe) return 1;
    let mult = 1;
    const hi = special(p, "higherFoePower");
    if (hi && b.foe.realm > b.me.realm) mult += hi;
    const bul = special(p, "bullyPower");
    if (bul && (["village_bully", "thug", "bandit", "bandit_chief"].includes(b.foe.id) || (b.foe.def && b.foe.def.cast === "bully"))) mult += bul;
    const riv = special(p, "rivalPower");
    if (riv && ((b.foe.def && (b.foe.def.npcRel === "rival" || b.foe.def.cast === "bully")) || b.foe.id === "rogue_cultivator")) mult += riv;
    return mult;
  }

  function dutyPenaltyMult(p) {
    const d = main(p), t = tier(p);
    if (!enabled() || !d || t < 1) return 1;
    const m = d.penalties && d.penalties.dutyPenaltyMult;
    return m && m > 1 ? 1 + (m - 1) * (t / 3) : 1;
  }

  function exposureRisk(p) {
    const d = main(p), t = tier(p);
    if (!enabled() || !d || t < 2 || !d.penalties || !d.penalties.exposureRisk) return 0;
    return d.penalties.exposureRisk * (t === 3 ? 1.25 : 0.75);
  }

  function recruiterDelta(p, sectName, alignment) {
    const d = main(p), t = tier(p);
    if (!enabled() || !d || t < 1) return { delta: 0, why: null };
    const r = d.recruiter || {};
    const specific = sectName && r[sectName] !== undefined ? r[sectName] : 0;
    const alignAdj = !specific && alignment && r[alignment] !== undefined ? r[alignment] : 0;
    const flat = (d.penalties && d.penalties.auditionFlat) || 0;
    const raw = (specific || alignAdj) + flat;
    if (!raw) return { delta: 0, why: null };
    const scale = [0, 0.55, 0.85, 1.0][t] || 1;
    const delta = Math.round(raw * scale * 1000) / 1000;
    const why = delta > 0.02 ? "your reputation as a " + d.name
      : delta < -0.02 ? "your " + d.name.toLowerCase() + " ways" : null;
    return { delta, why };
  }

  function chronicleLine(p) {
    const d = main(p);
    if (!enabled() || !d || tier(p) < 1 || !Array.isArray(d.chronicle) || !d.chronicle.length) return null;
    const place = (p.world && p.world.place) || "the borderlands";
    return U.pick(d.chronicle).replace(/\{place\}/g, place);
  }

  function crisisReady(p) {
    if (!enabled()) return false;
    const st = ensure(p), c = cfg();
    if (st.tier < 1 || !st.main) return false;
    if (p.flags && p.flags.lastCrisis !== undefined && p.age - p.flags.lastCrisis < 12) return false;
    if (st.tier === 3 && (st.defCount || 0) >= (c.crisisDefianceCount || 3)) return true;
    const top = topLeans(p, 2);
    const th1 = (c.thresholds && c.thresholds[1]) || 5.8;
    return top.length >= 2 && top[1].score >= th1 && (top[0].score - top[1].score) <= (c.crisisGap || 3);
  }

  function applyCrisis(p, mode) {
    const st = ensure(p), c = cfg();
    if (!p.flags) p.flags = {};
    p.flags.lastCrisis = p.age || 0;
    st.defCount = 0;
    if (mode === "reaffirm" && st.main) {
      st.lean[st.main] = Math.round(((st.lean[st.main] || 0) + 3.0) * 100) / 100;
      const d = def(st.main);
      st.shifts.push({ age: p.age || 0, tag: "resolve", id: st.main, delta: 3.0, reason: "crisis" });
      if (st.shifts.length > 8) st.shifts.shift();
      recompute(p);
      if (d) G.state.addLog("Your resolve hardens—you walk the " + d.name + " path without wavering.", "good");
    } else if (mode === "shift") {
      const top = topLeans(p, 3).filter(x => x.id !== st.main);
      const next = top[0];
      if (st.main) st.lean[st.main] = Math.round(((st.lean[st.main] || 0) * 0.55) * 100) / 100;
      if (next) {
        const th1 = (c.thresholds && c.thresholds[1]) || 5.8;
        st.lean[next.id] = Math.max(th1 + 0.5, Math.round((next.score + 2.5) * 100) / 100);
        st.main = next.id;
        st.shifts.push({ age: p.age || 0, tag: "pivot", id: next.id, delta: 2.5, reason: "crisis" });
        if (st.shifts.length > 8) st.shifts.shift();
        recompute(p);
        G.state.addLog("The crisis breaks your old habits—you turn toward the " + next.def.name + " path.", "event");
      } else {
        recompute(p);
      }
    } else if (mode === "clear") {
      Object.keys(st.lean).forEach(k => { st.lean[k] = Math.round(st.lean[k] * 0.45 * 100) / 100; });
      st.main = null; st.tier = 0;
      G.state.addLog("You lay down fixed labels and walk uncommitted once more.", "dim");
    }
  }

  // Applies either no-roll soft cost OR failed-roll defiance backlash + status dissonance.
  // Defiance reward ONLY triggers on real passed risk checks / won battles (`isDefianceWin`).
  function afterChoice(p, fitInfo, styleRaw, state) {
    if (!enabled() || !styleRaw) return { gainMult: 1 };
    const st = ensure(p), c = cfg(), t = st.tier || 0;
    const hadRoll = !!(state && state.hadRoll);
    const passed = !!(state && state.passed);
    const isDefianceWin = !!(fitInfo && fitInfo.opposed && t >= 1 && hadRoll && passed);
    const isDefianceFail = !!(fitInfo && fitInfo.opposed && t >= 1 && hadRoll && !passed);
    const isSoftOpposed = !!(fitInfo && fitInfo.opposed && t >= 1 && !hadRoll);

    if (isDefianceWin) {
      const prev = main(p), mult = defianceMultFor(p, fitInfo);
      st.defCount = (st.defCount || 0) + 1;
      record(p, styleRaw, c.defianceShift || 1.6, "defiance");
      G.state.addLog("Against your grain (" + (prev ? prev.name : "your path") + "), your gamble pays off (x" + mult + " reward).", "good");
      return { gainMult: mult, defiance: true };
    }

    if (isDefianceFail || isSoftOpposed) {
      const hpScale = G.stats ? G.stats.hpScale(p) : 1;
      const baseDmg = isDefianceFail ? (c.failBacklashHealth || 5) * t : (c.softCostHealth || 4);
      const dmg = Math.max(1, Math.round(baseDmg * hpScale));
      if (p.stats.health > dmg + 1) p.stats.health = Math.max(1, (G.stats ? G.stats.round1(p.stats.health - dmg) : p.stats.health - dmg));
      const disChance = isDefianceFail
        ? Math.min(0.35, ((c.failBacklashBase || 0.02) + 0.04) * t)
        : ((c.softCostDissonance && c.softCostDissonance[t]) || 0.2);
      if (G.status && U.chance(disChance)) G.status.add(p, "dissonance");
      else if (isSoftOpposed) G.state.addLog("Acting against your nature leaves a knot in your qi.", "bad", "Hearts -" + dmg);
      record(p, styleRaw, isSoftOpposed ? 1.15 : 0.75, "opposed");
      return { gainMult: 1, penalty: true };
    }

    record(p, styleRaw, 1, "choice");
    return { gainMult: gainMultFor(p, fitInfo, false) };
  }

  // Fallback tag inference when an action lacks explicit tags in Stage 1a
  function inferFromOutcome(o) {
    const tags = {};
    const fx = (o && o.effects) || {};
    if (fx.karma > 0) { tags.mercy = 1; tags.honor = 0.6; }
    if (fx.karma < 0) { tags.cruelty = 1; tags.ambition = 0.6; }
    if (fx.merit > 0) { tags.obedience = 0.8; tags.honor = 0.5; }
    if (fx.leaveSect) { tags.defiance = 1.2; }
    if (fx.gold > 25 && !fx.merit) { tags.greed = 0.8; }
    if (fx.battle) { tags.violence = 1; tags.risk = 0.8; }
    if (fx.learnPath) { tags.scholarship = 0.7; }
    if (fx.raid) { tags.risk = 1.1; tags.ambition = 0.6; }
    if (fx.npc && fx.npc.bond > 0) { tags.fellowship = 0.9; }
    if (fx.npc && fx.npc.die) { tags.cruelty = 1; tags.vengeance = 0.7; }
    return tags;
  }

  // Back-fill legacy saves without p.lifestyle deterministically (no RNG).
  function migrate(p) {
    if (p.lifestyle && typeof p.lifestyle === "object" && Object.keys(p.lifestyle.lean || {}).length) {
      return ensure(p);
    }
    ensure(p);
    const seed = {};
    if (p.stats && p.stats.karma >= 65) { seed.mercy = 2; seed.generosity = 1.5; seed.honor = 1.5; }
    else if (p.stats && p.stats.karma <= 35) { seed.cruelty = 2; seed.violence = 1.5; seed.ambition = 1.5; }
    else if (p.age >= 15) { seed.restraint = 1; seed.solitude = 1; }
    if (p.sect && G.sects && G.sects.def(p.sect)) {
      const sc = G.sects.def(p.sect);
      if (sc.alignment === "righteous") { seed.honor = (seed.honor || 0) + 1.5; seed.obedience = (seed.obedience || 0) + 1.5; }
      else if (sc.alignment === "demonic") { seed.cruelty = (seed.cruelty || 0) + 1.5; seed.ambition = (seed.ambition || 0) + 1.5; }
      else { seed.greed = (seed.greed || 0) + 1; seed.fellowship = (seed.fellowship || 0) + 1; }
    }
    if (p.tamedBeasts && p.tamedBeasts.length) { seed.nature = (seed.nature || 0) + 2; }
    if ((p.wins || 0) >= 5) { seed.violence = (seed.violence || 0) + 1.5; seed.risk = (seed.risk || 0) + 1.2; }
    if (p.flags && p.flags.declinedOffers !== undefined) { seed.defiance = (seed.defiance || 0) + 1.5; seed.solitude = (seed.solitude || 0) + 1; }
    // Temporarily evaluate even during migrate regardless of feature flag so shape is always valid
    if (Object.keys(seed).length && D()) {
      const st = p.lifestyle;
      const ageFactor = Math.max(0.6, Math.min(2.2, (p.age || 12) / 14));
      all().forEach(l => {
        let sum = 0;
        Object.keys(seed).forEach(k => { if (l.affinity && l.affinity[k]) sum += seed[k] * l.affinity[k]; });
        if (sum > 0.5) st.lean[l.id] = Math.round(sum * ageFactor * 10) / 10;
      });
      recompute(p);
    }
    return p.lifestyle;
  }

  // Computes expected net reward per unit gain of a risk roll to verify against-the-grain is a 70-110% gamble.
  function evalDefianceEV(baseChance, lifestyleId, tierLevel, unitReward, unitFailCost) {
    const d = def(lifestyleId), c = cfg();
    if (!d || !tierLevel) return baseChance * unitReward - (1 - baseChance) * (unitFailCost || 0);
    const keepBase = c.opposedKeepBase !== undefined ? c.opposedKeepBase : 0.91;
    const keepTier = c.opposedKeepPerTier !== undefined ? c.opposedKeepPerTier : 0.045;
    const keepMin = c.opposedKeepMin !== undefined ? c.opposedKeepMin : 0.44;
    const keep = Math.max(keepMin, keepBase - keepTier * tierLevel - Math.max(0, (d.defianceMult || 1.4) - 1.35) * 0.30 * (tierLevel / 3));
    const pDefy = U.clamp(baseChance * keep, 0.05, 0.99);
    const mult = 1 + ((d.defianceMult || 1.4) - 1) * (tierLevel / 3);
    const bl = (c.failBacklashBase || 0.02) * tierLevel + Math.max(0, (d.defianceMult || 1.4) - 1.35) * (c.failBacklashExcess || 0.04) * (tierLevel / 3);
    return pDefy * (unitReward * mult) - (1 - pDefy) * ((unitFailCost || 0) + unitReward * bl);
  }

  G.lifestyles = {
    TAGS, all, def, enabled, ensure, main, mainId, tier, tierName, is, topLeans,
    normalizeTags, fit, eventFits, record, recordItem, yearlyDecay, adjustChance, chanceMod,
    defianceMultFor, gainMultFor, afterChoice, inferFromOutcome, migrate, evalDefianceEV,
    special, mod, riders, buyPrice, sellPrice, masteryMult, meritMult, seclusionMult,
    refineBonus, breakFailMult, estateYieldMult, tameBonus, toxMult, battleDmgMult,
    dutyPenaltyMult, exposureRisk, recruiterDelta, chronicleLine, crisisReady, applyCrisis
  };
})();
