/* Game rules: aging, events, choices, items, breakthroughs, death. No DOM access, so
   the same code runs in the browser and in Node (see tools/simulate.js).
   Tunable numbers live in data/balance.json. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, S = G.state, U = G.util, C = G.cond, I = G.items, PA = G.paths, X = G.sects, F = G.family;
  const B = D.balance;

  const ST = () => G.stats;
  const LS = () => G.lifestyles;
  const SA = () => G.soulArts;
  let battleCtx = null;
  let activeBattleStyle = null;
  let lastStoryletPick = null, storyletSerial = 0;
  const NUM_KEYS = ["health", "hearts", "intelligence", "luck", "karma", "looks", "social", "charisma", "ruthlessness", "detachment", "influence", "proficiency", "river", "steel", "body", "mind", "qi", "gold", "lifespan", "merit", "bond"];
  const LABEL = { health: "Hearts", hearts: "Hearts", intelligence: "Intelligence", luck: "Luck", karma: "Karma", looks: "Looks", social: "Social", charisma: "Charisma", ruthlessness: "Ruthlessness", detachment: "Detachment", influence: "Influence", proficiency: "Proficiency", river: "River", steel: "Steel", body: "Body Endurance", mind: "Mind Endurance", qi: "Qi", gold: "Gold", lifespan: "Lifespan", merit: "Merit", bond: "Bond" };
  const NEG_IS_BAD = ["health", "hearts", "intelligence", "luck", "karma", "looks", "social", "charisma", "influence", "proficiency", "river", "steel", "body", "mind", "qi", "lifespan", "merit", "bond"];

  const eventById = id => D.events.find(e => e.id === id);
  const lastRealm = () => D.realms.length - 1;
  const eff = (p, k) => C.value(p, k); // stat including equipment bonuses

  /* ---------- derived numbers ---------- */
  function passiveQi(p) {
    if (p.age < 6 || !PA.hasMethod(p)) return 0; // with no method at all, nothing stirs
    return Math.round((3 + p.realm * 6) * D.roots[p.root].mult * (1 + eff(p, "intelligence") / 500 + eff(p, "river") / 900) * (1 + I.mod(p, "qiMult")));
  }

  // The owned pill with the best breakthrough bonus, or null.
  function bestPill(p) {
    let best = null;
    for (const id of Object.keys(p.inv)) {
      const d = I.def(id);
      if (d && d.onBreakthrough && (!best || d.onBreakthrough > best.onBreakthrough)) best = d;
    }
    return best;
  }

  // Highest chance any breakthrough can have at this realm: never above 90%, and lower as the realms rise.
  const breakCap = p => Math.max(B.breakthrough.capMin, B.breakthrough.capBase - p.realm * B.breakthrough.capPerRealm);

  // A pill helps less and less as the realms rise.
  const pillBonus = (p, pill) => pill ? pill.onBreakthrough * Math.max(B.breakthrough.pillMin, 1 - p.realm * B.breakthrough.pillDecay) : 0;

  function breakChance(p) {
    const b = B.breakthrough;
    const statBoost = Math.min(0.38, eff(p, "intelligence") / 450 + eff(p, "luck") / 550 + eff(p, "river") / 1100);
    const c = b.base + statBoost + D.roots[p.root].brk - p.realm * b.raw + I.mod(p, "breakBonus") + pillBonus(p, bestPill(p));
    return U.clamp(c, b.floor, breakCap(p));
  }

  // The worst a failed breakthrough can hurt right now.
  const failDamageRange = p => [B.breakthrough.failDamageMin + p.realm * B.breakthrough.failDamagePerRealm, B.breakthrough.failDamageMax + p.realm * B.breakthrough.failDamagePerRealm];

  function isBreakthroughReady(p) {
    const need = D.realms[p.realm].need;
    return need != null && p.qi >= need;
  }

  const canMeditate = p => p.alive && !p.pending && !p.meditated && p.age >= 3 && PA.hasMethod(p);
  const canSeclude = p => p.alive && !p.pending && p.age >= 6 && !isBreakthroughReady(p) && PA.hasMethod(p);

  // True when a failed breakthrough could kill the character right now.
  const breakthroughIsRisky = p => p.stats.health <= failDamageRange(p)[1] * (ST() ? ST().hpScale(p) : 1);

  // Armor: reduces a damage amount (positive number) by the player's guard.
  const guarded = (p, dmg) => { const g = I.mod(p, "guard"); return g ? Math.max(1, Math.round(dmg * (1 - g))) : dmg; };

  /* ---------- events ---------- */
  function eligibleEvents(p) {
    return D.events.filter(e => !e.mission &&
      p.age >= (e.minAge ?? 0) && p.age <= (e.maxAge ?? 999) &&
      p.realm >= (e.minRealm ?? 0) && p.realm <= (e.maxRealm ?? 99) &&
      !(e.once && U.hasOwn(p.flags, "seen_" + e.id)) &&
      !(e.id === "crisis_of_path" && (!LS() || !LS().crisisReady(p))) &&
      C.testAll(p, e.if) && (!e.with || G.people.candidates(p, e.with).length > 0));
  }

  function pickFrom(pool, getWeight) {
    const weightOf = getWeight || (e => e.weight === undefined ? 1 : e.weight);
    const total = pool.reduce((s, e) => s + weightOf(e), 0);
    if (!(total > 0)) return null;
    let r = U.random() * total;
    for (const e of pool) { r -= weightOf(e); if (r < 0) return e; }
    return pool[pool.length - 1];
  }
  function eventWeight(p, e) {
    const base = e.weight === undefined ? 1 : e.weight;
    if (!(base > 0)) return 0;
    const pacing = e.pacing || {}, severity = pacing.hardship || 0;
    if (!severity || !p.eventPacing) return base;
    const cfg = B.eventPacing;
    const factor = Math.max(cfg.minimumWeightFactor, 1 - p.eventPacing.hardship * severity * cfg.weightPenaltyPerPoint);
    return base * factor;
  }
  function pickFromEligible(p, excludeId) {
    const candidates = eligibleEvents(p).filter(e => {
      if (e.id === excludeId || !(eventWeight(p, e) > 0)) return false;
      const years = e.pacing && e.pacing.cooldownYears || 0;
      const last = p.eventPacing && p.eventPacing.lastFired[e.id];
      // last > age means time was rewound or the body swapped (soul arts): the old record no longer applies
      return !years || last === undefined || last > p.age || p.age - last >= years;
    });
    if (!candidates.length) return null;
    const cfg = B.storylets || {}, pools = {};
    for (const e of candidates) (pools[e.pool || "life"] = pools[e.pool || "life"] || []).push(e);
    const active = Object.keys(pools).map(id => ({ id, events: pools[id], weight: cfg.poolWeights && Object.prototype.hasOwnProperty.call(cfg.poolWeights, id) ? cfg.poolWeights[id] : 1 })).filter(x => x.weight > 0);
    if (!active.length) return null;
    const chosenPool = pickFrom(active, x => x.weight), events = chosenPool.events;
    const scored = events.map(e => {
      const condCount = Array.isArray(e.if) ? e.if.length : e.if ? 1 : 0;
      const bounds = (e.minAge !== undefined || e.maxAge !== undefined ? 1 : 0) + (e.minRealm !== undefined || e.maxRealm !== undefined ? 1 : 0) + (e.with ? 1 : 0);
      return { e, score: Math.max(0, Math.min(cfg.maxSalience || 5, (e.salience || 0) + condCount * (cfg.conditionSalience || 1) + bounds * (cfg.boundSalience || 1) + (e.once ? (cfg.onceSalience || 0) : 0))) };
    });
    const max = Math.max(...scored.map(x => x.score));
    const exploration = U.chance(cfg.lowerSalienceChance === undefined ? 0.2 : cfg.lowerSalienceChance);
    const ranked = exploration ? scored : scored.filter(x => x.score === max);
    const selected = pickFrom(ranked, x => eventWeight(p, x.e));
    lastStoryletPick = { serial: ++storyletSerial, pool: chosenPool.id, event: selected.e.id, salience: selected.score, activePools: active.length, candidates: candidates.map(e => e.id) };
    return selected.e;
  }
  function storyletStats() { return lastStoryletPick && Object.assign({}, lastStoryletPick); }
  function pickEvent(p) {
    return pickFromEligible(p, null);
  }
  function addHardship(p, points) {
    if (!(points > 0)) return;
    p.eventPacing = p.eventPacing || { hardship: 0, lastFired: {} };
    p.eventPacing.hardship = Math.min(B.eventPacing.maxHardship, (p.eventPacing.hardship || 0) + points);
  }

  // Starts the event or manual offer that was waiting behind the last one (if it still makes sense).
  function nextQueued(p) {
    if (!p.alive || p.pending) return;
    if (SA() && SA().nextPrompt(p)) return;
    if (p.queued) {
      const ev = eventById(p.queued) && eventById(p.queued).mission ? eventById(p.queued) : eligibleEvents(p).find(e => e.id === p.queued);
      p.queued = null;
      if (ev) { startEvent(p, ev); return; }
    }
    PA.nextOffer(p);
  }

  function startEvent(p, ev) {
    p.pending = ev.id;
    p.eventCount++;
    p.eventPacing = p.eventPacing || { hardship: 0, lastFired: {} };
    const cooldownYears = ev.pacing && ev.pacing.cooldownYears || 0;
    if (cooldownYears) p.eventPacing.lastFired[ev.id] = p.age;
    else delete p.eventPacing.lastFired[ev.id];
    if (ev.pacing && ev.pacing.hardship) addHardship(p, ev.pacing.hardship);
    if (ev.once) p.flags["seen_" + ev.id] = p.age;
    p.withNpc = null;
    if (ev.with) G.people.bindEvent(p, ev);
    S.addLog(G.people.fill(p, ev.text), "event");
  }

  // Probability of one outcome: base chance + stat scaling + conditional bonuses + lifestyle alignment.
  function outcomeChance(o, p, fitInfo) {
    if (o.chance === undefined) return 1;
    let c = o.chance;
    if (o.scale) for (const k in o.scale) c += C.value(p, k) * o.scale[k];
    if (o.bonus) for (const b of o.bonus) if (C.testAll(p, b.if)) c += b.add;
    c = U.clamp(c, 0.01, 0.99);
    return fitInfo && LS() ? LS().adjustChance(p, c, fitInfo) : c;
  }

  // Outcomes are tried in order; the first one whose "if" holds and whose roll succeeds wins.
  function resolveOutcomeMeta(p, choice, fitInfo) {
    let sawRoll = false;
    for (const o of choice.outcomes) {
      if (!C.testAll(p, o.if)) continue;
      const hasRoll = o.chance !== undefined;
      if (hasRoll) sawRoll = true;
      if (!hasRoll || U.random() < outcomeChance(o, p, fitInfo)) {
        return { o, hadRoll: sawRoll || !!(o.effects && o.effects.battle), passed: hasRoll };
      }
    }
    return { o: { text: "Nothing much happens." }, hadRoll: sawRoll, passed: false };
  }
  const resolveOutcome = (p, choice, fitInfo) => resolveOutcomeMeta(p, choice, fitInfo).o;

  /* ---------- effects ---------- */
  const isStat = k => C.STAT_NAMES.includes(k);
  const current = (p, k) => (k === "hearts" ? p.stats.health : isStat(k) ? p.stats[k] : k === "bond" ? F.bond(p) : p[k]);
  function setValue(p, k, v) {
    if (k === "hearts") p.stats.health = ST().clampStat(p, "health", v);
    else if (isStat(k)) p.stats[k] = ST().clampStat(p, k, v);
    else if (k === "lifespan") p.lifespan = Math.max(1, v);
    else if (k === "bond") { if (p.partner) p.partner.bond = U.clamp(v, 0, 100); }
    else p[k] = Math.max(0, v);
  }

  // A value is a number, [min,max], {base, perRealm}, or "-all".
  function resolveValue(v, p, key) {
    if (typeof v === "number") return v;
    if (Array.isArray(v)) return U.rand(v[0], v[1]);
    if (v === "-all") return -current(p, key);
    if (v && typeof v === "object") return Math.round((v.base || 0) + (v.perRealm || 0) * p.realm);
    return 0;
  }

  // The System: finish, expire and offer quests once a year.
  function yearlyQuests(p) {
    const Qs = G.quests;
    Qs.ensure(p);
    p.quests = p.quests.filter(a => {
      const q = Qs.def(a.id);
      if (!q) return false;
      if (Qs.complete(p, a)) {
        p.questsDone.push(a.id);
        S.addLog("[System] Quest complete: " + q.name + ". " + q.reward.text, "system");
        applyEffects(p, q.reward.effects, "");
        return false;
      }
      if (p.age >= a.deadline) {
        S.addLog("[System] Quest failed: " + q.name + ".", "system");
        if (q.fail) applyEffects(p, q.fail.effects, q.fail.text);
        return false;
      }
      return true;
    });
    const nq = Qs.offer(p);
    if (nq) S.addLog("[System] New quest: " + nq.name + ". " + nq.desc, "system");
  }

  // An outcome's "npc" changes ride along with its effects.
  const applyOutcome = (p, o, gainMult) => applyEffects(p, o.npc ? Object.assign({}, o.effects, { npc: o.npc }) : o.effects, o.text, gainMult);

  function applyEffects(p, fx, text, gainMult) {
    fx = fx || {};
    if (fx.meet) G.people.meet(p, fx.meet);
    if (fx.meetStatic && G.characters) G.characters.meet(p, fx.meetStatic);
    if (fx.sectManuals) {
      if (G.paths.canTake(p)) { p.manualOffer = G.paths.sectOffers(p); p.pending = "__manuals__"; }
      else S.addLog("You have no room left for another manual.", "sys");
    }
    if (fx.cast) G.people.makeCast(p);
    if (fx.tourney) G.tournament.step(p, fx.tourney);
    if (fx.castBond) G.people.castBond(p, fx.castBond);
    text = G.people.fill(p, text);
    const deltas = {};
    const promoBefore = X.promotion(p);
    const family = [];
    if (fx.partner && !p.partner) { const pt = F.addPartner(p, fx.partner); family.push(pt.name + " is now your " + (pt.cultivator ? "dao companion" : "partner")); }
    if (fx.child) { const c = F.addChild(p); if (c) family.push("child " + c.name + " born (" + D.roots[c.root].name + " root, talent " + c.talent + ")"); }
    if (fx.trainChild) { const c = F.trainChild(p, fx.trainChild); if (c) family.push(c.name + "'s talent " + (fx.trainChild > 0 ? "+" : "") + fx.trainChild); }
    const DWS_SCALE_KEYS = ["intelligence", "luck", "looks", "social", "charisma", "ruthlessness", "detachment", "influence", "proficiency", "river", "steel", "body", "mind"];
    for (const k of NUM_KEYS) {
      if (fx[k] === undefined || (k === "merit" && !p.sect) || (k === "bond" && !p.partner)) continue;
      let amount = resolveValue(fx[k], p, k);
      if (k === "karma" && amount) amount = G.karma.flow(amount);
      if (k === "merit" && amount > 0 && p.onMission) amount = Math.max(1, Math.round(amount * B.sect.missionMerit));
      if (k === "merit" && amount > 0 && LS()) amount = Math.max(1, Math.round(amount * LS().meritMult(p)));
      if (k === "qi" && amount > 0 && !PA.hasMethod(p)) amount = 0; // no method, nothing to absorb it
      if (k === "health" && fx[k] !== "-all" && amount !== 0) amount = Math.sign(amount) * Math.max(1, Math.round(Math.abs(amount) * ST().hpScale(p)));
      if ((k === "health" || k === "hearts") && amount < 0) amount = -guarded(p, -amount);
      // Scale legacy small continuous attribute deltas across higher cultivation realms so rewards match 0-949/1000.
      if (DWS_SCALE_KEYS.includes(k) && p.realm > 0 && amount !== 0 && Math.abs(amount) <= 12) {
        amount = ST().round1(amount * (1 + p.realm * 0.25));
      }
      if (gainMult && gainMult !== 1 && amount > 0 && k !== "health" && k !== "hearts" && k !== "lifespan") {
        amount = ST().round1(amount * gainMult);
        if (k === "qi" || k === "gold" || k === "merit") amount = Math.round(amount);
      }
      const before = current(p, k);
      setValue(p, k, before + amount);
      const d = ST().round1(current(p, k) - before);
      if (d) deltas[k] = d;
    }
    if (deltas.karma < 0) setValue(p, "ruthlessness", current(p, "ruthlessness") + Math.min(12, Math.abs(deltas.karma) * 0.6));
    else if (deltas.karma > 0) setValue(p, "river", current(p, "river") + Math.min(6, deltas.karma * 0.25));
    if (fx.partner || (fx.npc && fx.npc.bond > 0)) {
      setValue(p, "social", current(p, "social") + 1.5);
      setValue(p, "charisma", current(p, "charisma") + 1);
    }
    const gained = [];
    if (fx.items) {
      for (const id in fx.items) {
        const got = I.add(p, id, fx.items[id]);
        if (got) gained.push({ n: got, name: I.def(id).name });
      }
    }
    const learned = [];
    const refused = [];
    const learnOne = pid => {
      const d = pid && PA.def(pid);
      if (!d) return;
      if (PA.has(p, pid)) return;
      if (!PA.chosenBy(p, pid)) { refused.push(d.name); return; }
      const why = PA.whyNot(p, pid);
      if (why) { refused.push(d.name + " (" + why + ")"); return; }
      if (PA.queueOffer(p, pid, text || "A cultivation manual is within your grasp. Accept it, or keep your slot free?")) {
        learned.push({ name: d.name + " (offered)", worn: true });
      }
    };
    if (fx.learnPath) {
      const lp = fx.learnPath;
      if (Array.isArray(lp)) lp.forEach(learnOne);
      else learnOne(lp === "random" ? PA.randomPath(p) : typeof lp === "object" ? PA.randomPath(p, lp) : lp);
    }
    const forgot = [];
    if (fx.forgetPath) {
      const ids = fx.forgetPath === "all" ? PA.held(p).filter(e => PA.def(e.id).kind !== "base").map(e => e.id) : fx.forgetPath.filter(id => PA.has(p, id));
      ids.forEach(id => { forgot.push(PA.def(id).name); p.paths = p.paths.filter(e => e.id !== id && e.origin !== id); });
    }
    if (fx.setFlags) fx.setFlags.forEach(f => (p.flags[f] = p.age));
    if (fx.sect && fx.sect !== p.sect) X.join(p, fx.sect);
    if (fx.audition && !p.sect) {
      const name = typeof fx.audition === "string" ? fx.audition : fx.audition.sect, bonus = typeof fx.audition === "string" ? 0 : fx.audition.bonus || 0;
      const r = X.audition(p, name), chance = U.clamp(r.chance + bonus, 0.03, 0.97);
      if (U.random() < chance) { X.join(p, name); family.push("Accepted by the " + name + " (" + Math.round(chance * 100) + "% chance)"); }
      else { p.flags["rejected_" + name] = p.age; family.push("Turned away by the " + name + (r.why.length ? ", who noted " + r.why[0] : "") + " (" + Math.round(chance * 100) + "% chance)"); }
    }
    if (fx.offers) G.tournament.makeOffers(p, fx.offers);
    if (fx.estate) { p.estate = p.estate || { land: 0, disciples: 0 }; p.estate.land = Math.max(0, p.estate.land + (fx.estate.land || 0)); p.estate.disciples = Math.max(0, p.estate.disciples + (fx.estate.disciples || 0)); }
    if (fx.learnStrategy) G.strategies.learn(p, fx.learnStrategy);
    if (fx.lifestyle && LS()) LS().applyCrisis(p, fx.lifestyle);
    if (fx.raid && p.alive && !fx.die) G.raids.start(p, fx.raid);
    if (fx.raidStep) G.raids.step(p, fx.raidStep);
    if (fx.status) G.status.add(p, fx.status);
    if (fx.cureStatus) { if (fx.cureStatus === "all") (p.status || []).slice().forEach(s => G.status.remove(p, s.id)); else G.status.remove(p, fx.cureStatus); }
    if (fx.detox) p.toxin = Math.max(0, (p.toxin || 0) - fx.detox);
    if (fx.leaveSect) X.leave(p);
    if (fx.losePartner && p.partner) { family.push(p.partner.name + " is gone"); p.partner = null; p.flags.widowed = p.age; }
    if (fx.npc) G.people.apply(p, fx.npc).forEach(s => family.push(s));
    if (fx.meet && p.withNpc) { const n = G.people.cur(p); if (n) family.push("You meet " + n.name + " (" + G.data.people.relations[n.rel].label.toLowerCase() + ")"); }
    if (fx.meetStatic && p.withNpc) { const n = G.people.cur(p); if (n) family.push("Encountered " + (n.title ? n.title + " " : "") + n.name); }
    if (fx.next && p.alive && !fx.die) p.queued = Array.isArray(fx.next) ? U.pick(fx.next) : fx.next;
    if (fx.die) p.deathCause = fx.die;

    // Count consequences that actually happened, so a harmless resolution of
    // a risky event does not cool down the storyteller as strongly as a loss.
    let hardship = fx.die ? 3 : 0;
    const healthLoss = Math.max(0, -(deltas.health || 0)) + Math.max(0, -(deltas.hearts || 0));
    hardship += Math.min(2.5, healthLoss / 18);
    if (fx.losePartner || fx.npc && fx.npc.die) hardship += 2;
    if (fx.status) hardship += 0.75;
    if (forgot.length) hardship += 1;
    if (["gold", "qi", "lifespan", "karma", "merit"].some(k => deltas[k] < 0)) hardship += 0.5;
    addHardship(p, hardship);

    const keys = Object.keys(deltas);
    const bad = !!fx.die || forgot.length > 0 || NEG_IS_BAD.some(k => deltas[k] < 0);
    const good = keys.some(k => deltas[k] > 0) || gained.some(g => g.n > 0) || learned.length > 0;
    const cls = fx.die ? "bad" : bad && !good ? "bad" : good && !bad ? "good" : "";
    const parts = keys.map(k => LABEL[k] + " " + (deltas[k] > 0 ? "+" : "") + deltas[k])
      .concat(gained.map(g => (g.n > 0 ? "+" : "") + g.n + " " + g.name))
      .concat(family)
      .concat(learned.map(l => "Learned " + l.name))
      .concat(refused.map(n => /\(/.test(n) ? n : n + " did not choose you"))
      .concat(forgot.map(n => "Lost " + n));
    S.addLog(text || "Nothing much happens.", cls, parts.join(", "));
    if (fx.battle && p.alive && !fx.die) { G.battle.start(p, fx.battle, battleCtx); battleCtx = null; G.battle.auto(p); } // battles always play out by themselves, using your learned skills
    const promoAfter = X.promotion(p);
    if (promoAfter && promoAfter.ready && !(promoBefore && promoBefore.ready && promoBefore.next === promoAfter.next))
      S.addLog("You are ready for promotion to " + promoAfter.next.name + ". Open the Sect tab to take the trial.", "good");
  }

  /* ---------- time ---------- */
  // Advances one year. Returns the event that triggered (not yet shown), if any.
  // Neglecting compulsory duties gets worse every year in a row: merit and blood, then a
  // watchdog, public humiliation, demotion and finally expulsion.
  function dutyPenalty(p, missed) {
    const streak = (p.dutyMiss = (p.dutyMiss || 0) + 1), rank = X.rank(p);
    const dMult = LS() ? LS().dutyPenaltyMult(p) : 1;
    const lost = Math.min(p.merit || 0, Math.round((B.sect.dutyMerit + B.sect.dutyPerRank * rank) * missed * (1 + 0.5 * (streak - 1)) * dMult));
    const sc = ST().hpScale(p);
    const hp = Math.min(Math.max(0, p.stats.health - Math.round(10 * sc)), Math.min(Math.round(30 * sc), Math.round((2 + rank / 2) * streak * missed * sc * dMult)));
    p.merit -= lost;
    p.stats.health = Math.max(0, ST().round1(p.stats.health - Math.max(0, hp)));
    S.addLog("You neglected your compulsory sect duty" + (missed > 1 ? " (" + missed + " tasks)" : "") + (streak > 1 ? ", " + streak + " years running" : "") + ".", "bad", [lost ? "Merit -" + lost : "", hp > 0 ? "Hearts -" + ST().fmt(hp) + " (the sect punishes you)" : ""].filter(Boolean).join(", "));
    if (streak >= 7) {
      S.addLog("The sect has had enough. You are stripped of your robes and thrown out.", "bad");
      X.leave(p);
      p.dutyMiss = 0;
    } else if (streak >= 5) {
      p.sectRank = Math.max(0, p.sectRank - 1);
      p.merit = Math.min(p.merit, G.sects.current(p).ranks[p.sectRank].merit);
      S.addLog("You are demoted to " + X.rankName(p) + " for repeated neglect.", "bad");
      p.dutyEvent = "duty_humiliation";
    } else if (streak >= 3) p.dutyEvent = "duty_humiliation";
    else if (streak >= 2) p.dutyEvent = "duty_watchdog";
  }

  // Land and disciples pay back a little every year, and sometimes cause trouble.
  function estateYearly(p) {
    const es = p.estate;
    if (!p.sect || !es || !(es.land || es.disciples)) return;
    const em = LS() ? LS().estateYieldMult(p) : 1;
    const gold = Math.round(es.land * 14 * em), merit = Math.round((es.land * 2 + es.disciples * 4) * em);
    p.gold += gold; p.merit += merit;
    S.addLog("Your holdings pay out: " + [gold ? gold + " gold" : "", merit ? merit + " merit" : ""].filter(Boolean).join(", ") + ".", "good");
    if (es.disciples && U.chance(0.05 * es.disciples)) {
      const r = U.random();
      if (r < 0.4) { es.disciples--; setValue(p, "karma", current(p, "karma") + 2); p.gold += 80; S.addLog("One of your disciples breaks through and leaves to make their name. They send you a generous gift.", "good", "Gold +80, Karma +2"); }
      else if (r < 0.75) { p.merit += 25; S.addLog("A disciple of yours wins the sect's small tournament, and your name is spoken in praise.", "good", "Merit +25"); }
      else { es.disciples--; p.merit = Math.max(0, p.merit - 30); S.addLog("A disciple of yours is caught stealing from the sect and runs. You are held responsible.", "bad", "Merit -30"); }
    }
    if (es.land && U.chance(0.06 * es.land)) { p.gold = Math.max(0, p.gold - 40); S.addLog("Bandits raid one of your sect farms.", "bad", "Gold -40"); }
  }

  function advanceYear(p, secluded, eventChance) {
    if (SA()) SA().preYear(p);
    const missed = p.sect ? X.dutiesUndone(p) : 0, dutyUndone = missed > 0;
    p.age++;
    if (p.eventPacing) p.eventPacing.hardship = Math.max(0, p.eventPacing.hardship - B.eventPacing.hardshipDecayPerYear);
    p.meditated = false; p.duty = false; p.social = 0; p.acts = 0; p.affairs = 0;
    if (p.toxin) p.toxin = Math.max(0, p.toxin - 8);
    const gain = Math.round(passiveQi(p) * (secluded ? B.seclusion.qiBonus : 1));
    p.qi += gain;
    const stipend = X.stipend(p) + (G.school ? G.school.yearlyStipend(p) : 0);
    p.gold += stipend;
    p.dutyEvent = null;
    if (dutyUndone) dutyPenalty(p, missed);
    else if (p.sect) p.dutyMiss = 0;
    const bereaved = F.yearly(p);
    if (bereaved) S.addLog(bereaved, "bad");
    G.people.yearly(p).forEach(l => S.addLog(l.text, l.cls));
    yearlyQuests(p);
    G.tournament.yearly(p);
    const old = p.age > p.lifespan * B.oldAge.start;
    const vit = Math.min(0.85, I.mod(p, "vitality") + Math.min(0.35, eff(p, "body") / 2500));
    const change = old
      ? -Math.max(1, Math.round(U.rand(B.oldAge.drainMin, B.oldAge.drainMax) * (1 - vit) * ST().hpScale(p)))
      : Math.round((U.rand(B.regen.min, B.regen.max) + Math.round(p.realm * B.regen.perRealm)) * ST().hpScale(p));
    setValue(p, "health", p.stats.health + change + Math.round(I.mod(p, "regen") * ST().hpScale(p)));
    if (p.realm < 3 && !p.bodyRestored && p.age > p.lifespan * 0.7) setValue(p, "looks", current(p, "looks") - 0.5);
    G.paths.yearly(p, secluded);
    G.status.yearly(p);
    G.strategies.yearly(p);
    if (LS()) LS().yearlyDecay(p);
    if (G.school) G.school.yearly(p);
    G.chronicle.yearly(p);
    if (p.sectGift && p.sect) G.sects.offerGift(p);
    if (G.raids && !p.pending && !p.raid && p.age >= 14 && U.chance(G.data.dungeons.config.gateChance) && G.raids.eligible(p, true).length) G.raids.start(p, "gate");
    estateYearly(p);
    if (SA()) SA().yearly(p);
    if (p.realityTrap && p.realityTrap.active) {
      p.realityTrap.turnsLeft--;
      S.addLog(p.realityTrap.clueLog, "dim");
      if (p.realityTrap.turnsLeft <= 0) {
        p.deathCause = "Died trapped inside an endless layered illusion (" + p.realityTrap.foeName + ")";
        p.realityTrap = null;
      }
    }
    const ev = p.dutyEvent && p.sect ? eventById(p.dutyEvent) : G.tournament.due(p) ? eventById("tourney_start") : U.chance(eventChance !== undefined ? eventChance : secluded ? B.seclusion.eventChance : B.eventChance) ? pickEvent(p) : null;
    return { gain, stipend, event: ev, ups: [] };
  }

  function logLevelUps(ups) {
    for (const u of ups) S.addLog("Your " + u.name + " reaches the " + u.levelName + " level.", "good");
  }

  function ageUp() {
    const p = S.p;
    if (!p.alive || p.pending) return;
    const r = advanceYear(p, false);
    logLevelUps(r.ups);
    if (r.event) {
      startEvent(p, r.event);
      // Some years, a second thing happens right after the first.
      if (U.chance(B.secondEventChance)) { const second = pickFromEligible(p, r.event.id); if (second) p.queued = second.id; }
    }
    else S.addLog(U.pick(D.flavor.quiet), "dim", [r.gain ? "Qi +" + r.gain : "", r.stipend ? "Gold +" + r.stipend + " (sect stipend)" : ""].filter(Boolean).join(", "));
    checkDeath(); S.save();
  }

  // Skip up to `years` years of quiet cultivation. Stops early for events, a
  // ready breakthrough, low health, or death.
  function seclude(years) {
    const p = S.p;
    if (!canSeclude(p)) return;
    years = years || 10;
    let total = 0, pay = 0, n = 0, reason = "", ev = null, ups = [];
    for (let i = 0; i < years; i++) {
      const r = advanceYear(p, true);
      const sm = LS() ? LS().seclusionMult(p) : 1;
      const sg = Math.round(r.gain * sm);
      if (sg > r.gain) p.qi += (sg - r.gain);
      total += sg; pay += r.stipend; n++; ups = ups.concat(r.ups);
      if (r.event) { ev = r.event; reason = "An event interrupts your seclusion."; break; }
      if (isDead(p)) break;
      if (isBreakthroughReady(p)) { reason = "You sense a breakthrough is near and emerge."; break; }
      if (ST().hpPct(p) < B.seclusion.stopBelowHealth) { reason = "Your body is weak, so you end the seclusion early."; break; }
    }
    setValue(p, "river", current(p, "river") + n * 0.35);
    setValue(p, "detachment", current(p, "detachment") + n * 0.4);
    setValue(p, "mind", current(p, "mind") + n * 0.25);
    S.addLog("You spend " + n + " year" + (n > 1 ? "s" : "") + " in seclusion." + (reason ? " " + reason : ""), "dim", "Qi +" + total + (pay ? ", Gold +" + pay : ""));
    logLevelUps(ups);
    if (ev) startEvent(p, ev);
    checkDeath(); S.save();
  }

  function meditate() {
    const p = S.p;
    if (!p.alive || p.pending || p.meditated) return;
    if (!PA.hasMethod(p)) { S.addLog("You sit and breathe, but without a manual of cultivation nothing stirs.", "dim", "You need a manual or path first"); S.save(); return; }
    p.meditated = true;
    const gain = Math.round((passiveQi(p) * 2 + U.rand(5, 15)) * (1 + I.mod(p, "meditation")));
    const risk = Math.max(0, B.meditation.riskChance - I.mod(p, "safety") - eff(p, "mind") * 0.00004);
    if (U.chance(risk)) {
      const dmg = Math.max(1, Math.round(U.rand(B.meditation.riskDamageMin, B.meditation.riskDamageMax) * ST().hpScale(p))), half = Math.round(gain / 2);
      p.qi += half; setValue(p, "health", p.stats.health - dmg);
      S.addLog("Your qi deviates during meditation!", "bad", "Hearts -" + ST().fmt(dmg) + ", Qi +" + half);
      if (U.chance(0.25)) G.status.add(p, "qi_deviation");
    } else {
      p.qi += gain;
      setValue(p, "mind", current(p, "mind") + 0.6);
      setValue(p, "river", current(p, "river") + 0.4);
      setValue(p, "proficiency", current(p, "proficiency") + 0.5);
      S.addLog("You meditate deeply and absorb spiritual energy.", "good", "Qi +" + gain);
    }
    checkDeath(); S.save();
  }

  function choose(i) {
    const p = S.p;
    if (!p.alive || !p.pending) return;
    if (p.pending === G.battle.PENDING || p.pending === G.tournament.PENDING || p.pending === G.raids.PENDING || p.pending === "__manuals__" || p.pending === "__tame__" || p.pending === "__illusion__") return; // a battle or an offer must be settled first
    const ev = eventById(p.pending);
    if (!ev) { p.pending = null; return; }
    const c = ev.choices[i];
    if (!c || !C.testAll(p, c.if)) return;
    const ls = LS(), cachedFit = ls ? ls.eventFits(p, ev)[i] : null;
    const meta = resolveOutcomeMeta(p, c, cachedFit);
    const o = meta.o;
    const tags = c.style || (ls && ls.enabled() ? ls.inferFromOutcome(o) : null);
    const fitInfo = (c.style && cachedFit) ? cachedFit : (ls && tags ? ls.fit(p, tags) : null);
    battleCtx = { src: p.onMission ? "mission" : "event", id: ev.id, npcId: p.withNpc || null };
    activeBattleStyle = (o.effects && o.effects.battle && ls && ls.enabled()) ? { fit: fitInfo, tags } : null;
    p.pending = null;
    let gainMult = 1;
    if (!activeBattleStyle && ls && ls.enabled() && tags) {
      gainMult = ls.afterChoice(p, fitInfo, tags, { hadRoll: meta.hadRoll, passed: meta.passed }).gainMult;
    }
    applyOutcome(p, o, gainMult);
    battleCtx = null;
    if (!p.battle) activeBattleStyle = null;
    checkDeath();
    if (!p.pending) p.withNpc = null;
    nextQueued(p);
    if (!p.pending) p.onMission = false;
    S.save();
  }

  /* ---------- battles ---------- */
  // Called by Game.battle when a fight ends. The outcome comes from the event that started it.
  function finishBattle(p, result, b) {
    const sp = b.spec, foeD = G.battle.foeDefOf(b), name = b.foe.name, sc = b.me.hpScale || ST().hpScale(p);
    if (result === "lose") p.stats.health = sp.lethal ? 0 : Math.min(p.stats.health, Math.round(B.battle.loseHealth * sc));
    else setValue(p, "health", Math.max(1, Math.round(b.me.startHealth * (1 - (1 - Math.min(1, b.me.hp / b.me.startHp)) * B.battle.woundShare))));
    p.pending = null;
    S.addLog("⚔ Battle with " + name + " (" + b.turn + " round" + (b.turn > 1 ? "s" : "") + "): " + (result === "win" ? "victory" : result === "lose" ? "defeat" : "you got away") + ".", "dim", "", b.log.slice(), b.replay || null);
    const postStart = p.log.length;
    const bStyle = activeBattleStyle; activeBattleStyle = null;
    let winGainMult = 1;
    if (bStyle && LS() && LS().enabled() && result !== "flee") {
      winGainMult = LS().afterChoice(p, bStyle.fit, bStyle.tags, { hadRoll: true, passed: result === "win" }).gainMult;
    }
    if (result === "win") {
      p.wins = (p.wins || 0) + 1;
      const cLoot = LS() && LS().enabled() ? (1 + LS().special(p, "combatLootMult")) : 1;
      winGainMult = Math.round(winGainMult * cLoot * 100) / 100;
      setValue(p, "steel", current(p, "steel") + 2.5);
      setValue(p, "proficiency", current(p, "proficiency") + 3);
      setValue(p, "influence", current(p, "influence") + 2 + b.foe.realm * 2);
      if (sp.lethal || (sp.win && sp.win.effects && sp.win.effects.npc && sp.win.effects.npc.die)) setValue(p, "ruthlessness", current(p, "ruthlessness") + 5);
      if (b.foe.realm > b.me.realm) p.flags.giantslayer = p.age;
      applyEffects(p, sp.win && sp.win.effects, (sp.win && sp.win.text) || "You defeat " + name + ".", winGainMult);
      if (foeD && foeD.loot) applyEffects(p, foeD.loot, "Spoils from " + name + ".", winGainMult);
      const killed = sp.lethal || (sp.win && sp.win.effects && sp.win.effects.npc && sp.win.effects.npc.die) || (foeD && !foeD.npc && foeD.methods && foeD.methods.length);
      if (killed && PA.has(p, "power_of_gluttony")) PA.devour(p, foeD, b.foe.realm);
      if (SA() && !(sp.lethal || (sp.win && sp.win.effects && sp.win.effects.npc && sp.win.effects.npc.die))) SA().offerSnatch(p, foeD, b.foe.realm, name, battleCtx && battleCtx.npcId ? G.people.get(p, battleCtx.npcId) : null);
      if ((!foeD || !foeD.npc || killed) && PA.has(p, "corpse_refiner") && !PA.isPowerSuppressed(p) && (!foeD || foeD.kind !== "construct")) {
        const cqi = 15 + b.foe.realm * 15;
        p.qi += cqi;
        let pillMsg = "Qi +" + cqi;
        if (U.chance(0.25)) {
          const pid = b.foe.realm >= 4 ? "marrow_pill" : "healing_pill";
          if (I.def(pid)) { I.add(p, pid, 1); pillMsg += ", +1 " + I.def(pid).name; }
        }
        S.addLog("Corpse Refiner extracts essence from " + name + ".", "good", pillMsg);
      }
    } else if (result === "lose") {
      p.losses = (p.losses || 0) + 1;
      if (sp.lethal) applyEffects(p, { die: "Slain by " + name }, (sp.lose && sp.lose.text) || name + " strikes you down.");
      else applyEffects(p, sp.lose && sp.lose.effects, (sp.lose && sp.lose.text) || "You are beaten senseless and left in the dirt.");
    } else {
      applyEffects(p, sp.flee && sp.flee.effects, (sp.flee && sp.flee.text) || "You get away, hurt and out of breath.");
    }
    if (b.replay) {
      const bits = [];
      for (let li = postStart; li < p.log.length; li++) {
        const le = p.log[li];
        if (!le) continue;
        if (le.fx) bits.push(le.fx);
        else if (le.text && /gluttony|devour|spoil|extract/i.test(le.text)) bits.push(le.text);
      }
      if (bits.length) b.replay.loot = bits.join(" · ").slice(0, 140);
    }
    G.strategies.afterBattle(p, result, b.foe.realm);
    p.battle = null; p.withNpc = null; battleCtx = null;
    checkDeath(); nextQueued(p);
    if (!p.pending) p.onMission = false;
    S.save();
  }

  function battleAct(action) {
    const p = S.p;
    if (!p.alive || !p.battle) return;
    G.battle.act(p, action);
    if (p.battle) S.save();
  }

  function battleAuto() {
    const p = S.p;
    if (!p.alive || !p.battle) return;
    G.battle.auto(p);
  }

  /* ---------- people ---------- */
  // Spend some of this year's time on a person. `actionId` comes from data/people.json.
  function social(id, actionId) {
    const p = S.p;
    if (!p.alive || p.pending) return;
    const info = G.people.actions(p, id).find(x => x.a.id === actionId);
    if (!info || !info.ok) return;
    const a = info.a;
    p.withNpc = id;
    if (a.gold) p.gold -= a.gold;
    if (a.merit) p.merit -= a.merit;
    if (a.item) I.add(p, a.item, -1);
    p.social = (p.social || 0) + 1;
    setValue(p, "social", current(p, "social") + 1.2);
    setValue(p, "charisma", current(p, "charisma") + 0.6);
    if (["bully", "extort", "threaten", "insult"].includes(a.id)) setValue(p, "ruthlessness", current(p, "ruthlessness") + 2.5);
    const ls = LS(), fitInfo = ls ? ls.fit(p, a.style || null) : null;
    const meta = resolveOutcomeMeta(p, a, fitInfo);
    const o = meta.o;
    const tags = a.style || (ls && ls.enabled() ? ls.inferFromOutcome(o) : null);
    const fitEff = (a.style && fitInfo) ? fitInfo : (ls && tags ? ls.fit(p, tags) : null);
    battleCtx = { src: "social", id: actionId, npcId: id };
    activeBattleStyle = (o.effects && o.effects.battle && ls && ls.enabled()) ? { fit: fitEff, tags } : null;
    let gainMult = 1;
    if (!activeBattleStyle && ls && ls.enabled() && tags) gainMult = ls.afterChoice(p, fitEff, tags, { hadRoll: meta.hadRoll, passed: meta.passed }).gainMult;
    applyOutcome(p, o, gainMult);
    battleCtx = null;
    if (!p.battle) activeBattleStyle = null;
    checkDeath();
    if (!p.pending) p.withNpc = null;
    nextQueued(p);
    S.save();
  }

  // Spend some spare time on an activity from data/activities.json.
  function activity(id) {
    const p = S.p;
    if (!p.alive || p.pending) return;
    const info = G.activities.groups(p).reduce((r, g) => r.concat(g.items), []).find(x => x.a.id === id);
    if (!info || !info.ok) return;
    const a = info.a;
    p.withNpc = null;
    if (a.gold) p.gold -= a.gold;
    if (a.item) I.add(p, a.item, -1);
    if (a.group === "Sect") p.affairs = (p.affairs || 0) + 1; else p.acts = (p.acts || 0) + 1;
    S.addLog("You decide to: " + a.label.replace(/ \(\d+ gold\)$/, "").toLowerCase() + ".", "dim");
    const ls = LS(), fitInfo = ls ? ls.fit(p, a.style || null) : null;
    const meta = resolveOutcomeMeta(p, a, fitInfo);
    const o = meta.o;
    const tags = a.style || (ls && ls.enabled() ? ls.inferFromOutcome(o) : null);
    const fitEff = (a.style && fitInfo) ? fitInfo : (ls && tags ? ls.fit(p, tags) : null);
    battleCtx = { src: "activity", id: id, group: a.group || "" };
    activeBattleStyle = (o.effects && o.effects.battle && ls && ls.enabled()) ? { fit: fitEff, tags } : null;
    let gainMult = 1;
    if (!activeBattleStyle && ls && ls.enabled() && tags) gainMult = ls.afterChoice(p, fitEff, tags, { hadRoll: meta.hadRoll, passed: meta.passed }).gainMult;
    applyOutcome(p, o, gainMult);
    battleCtx = null;
    if (!p.battle) activeBattleStyle = null;
    checkDeath();
    if (!p.pending) p.withNpc = null;
    nextQueued(p);
    S.save();
  }

  /* ---------- sect missions and promotion ---------- */
  const canSectAct = p => p.alive && !p.pending && !!X.current(p);

  // Take a mission from this year's board. Missions do not use up the year: you may take up to
  // balance.sect.missionsPerYear of them, and one is compulsory (skipping it costs merit when the year ends).
  // A mission is either a single roll ("outcomes") or an event chain ("event", see data/events/missions.json).
  function doMission(id) {
    const p = S.p;
    if (!canSectAct(p) || !X.board(p).some(m => m.id === id)) return;
    const m = X.missionById(id);
    p.board.done.push(id);
    p.meditated = true; p.duty = true; // the mission takes the time you would have meditated
    p.onMission = true;
    S.addLog("Mission: " + m.name + (X.isDuty(p, id) ? " (compulsory)" : "") + ".", "dim");
    if (m.event && eventById(m.event)) startEvent(p, eventById(m.event));
    else { battleCtx = { src: "mission", id: m.id }; const o = resolveOutcome(p, m); applyOutcome(p, o); battleCtx = null; }
    checkDeath();
    if (!p.pending) p.onMission = false;
    nextQueued(p);
    S.save();
  }

  // Spend a year on the trial for the next rank.
  function promotionTrial() {
    const p = S.p;
    if (!canSectAct(p)) return;
    const pr = X.promotion(p);
    if (!pr || !pr.ready) return;
    const chance = X.trialChance(p), bs = B.sect;
    const r = advanceYear(p, false);
    p.meditated = true; p.duty = true;
    logLevelUps(r.ups);
    S.addLog("You sit the trial for " + pr.next.name + ".", "dim", r.stipend ? "Gold +" + r.stipend + " (stipend)" : "");
    if (U.random() < chance) {
      p.sectRank++;
      if (G.chronicle) G.chronicle.recordMilestone("promotion", p, pr.next.name);
      G.tournament.openWindow(p, "promotion");
      applyEffects(p, pr.next.reward && pr.next.reward.effects, "PROMOTED! You are now " + pr.next.name + " of the " + p.sect + ". " + (pr.next.reward ? pr.next.reward.text : ""));
    } else {
      const dmg = guarded(p, Math.max(1, Math.round(U.rand(bs.failHealthMin, bs.failHealthMax) * ST().hpScale(p)))), lost = Math.round(p.merit * bs.failMeritLoss);
      setValue(p, "health", p.stats.health - dmg);
      p.merit -= lost;
      S.addLog("You fail the trial. The examiners send you back to train.", "bad", "Hearts -" + ST().fmt(dmg) + ", Merit -" + lost);
    }
    checkDeath(); nextQueued(p); S.save();
  }

  function breakthrough() {
    const p = S.p;
    if (!p.alive || p.pending || !isBreakthroughReady(p)) return;
    const pill = bestPill(p);
    const chance = breakChance(p);
    if (pill) I.add(p, pill.id, -1);
    if (U.random() < chance) {
      const oldMax = ST().maxHearts(p);
      p.realm++; p.highest = Math.max(p.highest, p.realm); p.qi = 0;
      const bonus = D.realms[p.realm].life, heal = B.breakthrough.successHeal;
      p.lifespan += bonus;
      const rScale = 10 + p.realm * 5;
      setValue(p, "body", current(p, "body") + Math.round(28 + p.realm * 6));
      setValue(p, "mind", current(p, "mind") + Math.round(28 + p.realm * 6));
      setValue(p, "intelligence", current(p, "intelligence") + rScale);
      setValue(p, "luck", current(p, "luck") + Math.round(rScale * 0.7));
      setValue(p, "looks", current(p, "looks") + Math.round(rScale * 0.75));
      setValue(p, "charisma", current(p, "charisma") + Math.round(rScale * 0.7));
      setValue(p, "influence", current(p, "influence") + Math.round(rScale * 0.85));
      setValue(p, "river", current(p, "river") + Math.round(rScale * 0.55));
      setValue(p, "steel", current(p, "steel") + Math.round(rScale * 0.6));
      setValue(p, "proficiency", current(p, "proficiency") + Math.round(rScale * 0.75));
      const newMax = ST().maxHearts(p);
      setValue(p, "health", p.stats.health + Math.max(0, newMax - oldMax) * 0.9 + heal * ST().hpScale(p));
      if (D.realms[p.realm].name === "Body Restoration") {
        const targetAge = Math.max(18, Math.min(24, Math.round(p.age * 0.25)));
        const shed = Math.max(0, p.age - targetAge);
        p.age -= shed;
        if (shed) {
          p.children.forEach(c => { c.born -= shed; });
          Object.keys(p.flags).forEach(k => { if (typeof p.flags[k] === "number") p.flags[k] -= shed; });
          (p.people || []).forEach(n => { if (typeof n.seen === "number") n.seen -= shed; });
        }
        p.bodyRestored = true;
        setValue(p, "body", current(p, "body") + 150);
        setValue(p, "mind", current(p, "mind") + 150);
        setValue(p, "looks", current(p, "looks") + 180);
        setValue(p, "intelligence", current(p, "intelligence") + 120);
        setValue(p, "luck", current(p, "luck") + 100);
        setValue(p, "charisma", current(p, "charisma") + 100);
        setValue(p, "river", current(p, "river") + 90);
        setValue(p, "steel", current(p, "steel") + 90);
        p.toxin = 0;
        p.status = [];
        p.stats.health = ST().maxHearts(p);
        S.addLog("BODY RESTORATION! Your flesh sheds " + shed + " years, returning to youth at age " + p.age + " with transcendent power!", "good",
          "Age -" + shed + ", Lifespan +" + bonus + ", Hearts " + ST().fmt(p.stats.health) + " (MAX), Body/Mind +150, Looks +180, Intelligence +120, Luck +100, Power +45");
      } else {
        S.addLog("BREAKTHROUGH! You ascend to " + D.realms[p.realm].name + "!" + (pill ? " (" + pill.name + " aided you)" : ""), "good",
          "Lifespan +" + bonus + ", Max Hearts " + ST().fmt(newMax) + " (" + ST().hpBand(newMax).name + ")" + (heal ? ", Health +" + heal : ""));
      }
    } else {
      const b = B.breakthrough, fr = failDamageRange(p), bf = LS() ? LS().breakFailMult(p) : 1;
      const dmg = guarded(p, Math.max(1, Math.round(U.rand(fr[0], fr[1]) * ST().hpScale(p) * bf)));
      const qiFrac = Math.min(b.failQiLossMax, b.failQiLoss + p.realm * b.failQiLossPerRealm);
      const lost = Math.floor(p.qi * qiFrac * bf);
      const lifeLoss = p.realm >= 2 ? Math.round(U.rand(b.failLifeLoss[0], b.failLifeLoss[1]) * (1 + p.realm * b.failLifePerRealm) * bf) : 0;
      setValue(p, "health", p.stats.health - dmg);
      p.qi -= lost; p.lifespan -= lifeLoss;
      let extra = "";
      const hd = b.heartDemon;
      if (p.realm >= hd.minRealm && U.random() < hd.chance + (p.realm - hd.minRealm) * hd.perRealm) {
        const w = U.rand(hd.loss[0], hd.loss[1]);
        setValue(p, "intelligence", current(p, "intelligence") - w);
        setValue(p, "mind", current(p, "mind") - w);
        extra = ", Intelligence -" + w + ", Mind -" + w + " (a heart demon takes hold)";
      }
      S.addLog("The breakthrough fails! Your meridians shudder." + (pill ? " (" + pill.name + " was wasted)" : ""), "bad",
        "Hearts -" + ST().fmt(dmg) + ", Qi -" + lost + (lifeLoss ? ", Lifespan -" + lifeLoss : "") + extra);
    }
    checkDeath(); S.save();
  }

  /* ---------- items ---------- */
  // Pills are poison in quantity: toxin builds with each pill, fades slowly, and too much kills.
  function addToxin(p, n) {
    p.toxin = Math.max(0, (p.toxin || 0) + n);
    const t = p.toxin, sc = ST().hpScale(p);
    if (t >= 100) {
      if (U.chance(Math.min(1, (t - 90) / 40))) { p.deathCause = "Overdosed on pills"; S.addLog("Your qi convulses. The pills turn on you, and your body cannot clear them.", "bad"); }
      else { const d = Math.max(1, Math.round(30 * sc)); p.stats.health = Math.max(1, ST().round1(p.stats.health - d)); S.addLog("Your vision whites out. You survive the overdose by sheer luck.", "bad", "Hearts -" + ST().fmt(d)); }
    } else if (t >= 70) { const d = Math.max(1, Math.round(10 * sc)); p.stats.health = Math.max(1, ST().round1(p.stats.health - d)); setValue(p, "looks", current(p, "looks") - 2); S.addLog("Your hands shake and black blood wells under your nails. Too many pills.", "bad", "Hearts -" + ST().fmt(d) + ", Looks -2"); }
    else if (t >= 45) S.addLog("Your meridians ache and your tongue tastes of metal. Stop taking pills for a while.", "dim");
  }

  /* ---------- cultivation paths ---------- */
  // Great paths are sold by grade; common methods are cheap manuals. Nobody sells either to a bare mortal.
  const canBuyPath = (p, id) => { const d = G.paths.def(id), pr = d && d.price > 0 ? (LS() ? LS().buyPrice(p, d.price) : d.price) : 0; return !!d && p.alive && !p.pending && (d.kind === "base" ? d.grade <= G.data.paths.config.shopMaxGrade : d.kind === "method") && pr > 0 && p.gold >= pr && (p.realm >= 1 || G.paths.count(p) > 0) && p.realm >= (d.minRealm || 0) && !G.paths.whyNot(p, id); };
  function buyPath(id) {
    const p = S.p, d = G.paths.def(id);
    if (!canBuyPath(p, id)) return;
    const pr = LS() ? LS().buyPrice(p, d.price) : d.price;
    p.gold -= pr;
    G.paths.learn(p, id);
    if (d.style && LS()) LS().record(p, d.style, 0.8, "manual");
    S.addLog("You buy the " + d.name + " for " + pr + " gold. It is yours for life.", "good", d.desc);
    S.save();
  }
  function cureStatus(id, i) { const p = S.p; if (p.alive && !p.pending && G.status.cure(p, id, i)) { checkDeath(); S.save(); } else S.save(); }
  function negotiate(id) { const p = S.p; if (p.alive && !p.pending && p.sect && G.tournament.negotiate(p, id)) { checkDeath(); S.save(); } }
  function pickPathSkill(i, skillId) { const p = S.p; if (p.alive && G.paths.pick(p, i, skillId)) { checkDeath(); S.save(); } }
  function mergePaths(hid) { const p = S.p; if (p.alive && !p.pending && G.paths.merge(p, hid)) { checkDeath(); S.save(); } }

  function useItem(id) {
    const p = S.p, d = I.def(id);
    if (!p.alive || !d || d.type !== "consumable" || !d.use || I.count(p, id) < 1) return;
    I.add(p, id, -1);
    let fx = d.use, tox = d.tox || 0;
    if (PA.has(p, "feast_elixir_buffer") && !PA.isPowerSuppressed(p)) {
      fx = {};
      for (const k of Object.keys(d.use)) {
        const v = d.use[k];
        if (typeof v === "number" && v > 0) fx[k] = Math.round(v * 1.35);
        else if (v && typeof v === "object" && v.base !== undefined) fx[k] = { base: Math.round(v.base * 1.35), perRealm: Math.round((v.perRealm || 0) * 1.35) };
        else fx[k] = v;
      }
      tox = Math.round(tox * 0.6);
      S.addLog("Feast & Elixir Buffer amplifies the nourishment and purifies the residue.", "good");
    }
    applyEffects(p, fx, "You use a " + d.name + ".");
    if (d.style && LS()) LS().recordItem(p, d, "item", 0.45);
    if (tox && LS()) tox = Math.max(1, Math.round(tox * LS().toxMult(p)));
    if (tox) addToxin(p, tox);
    checkDeath(); S.save();
  }

  function equipItem(id) {
    const p = S.p, d = I.def(id);
    if (!p.alive || !d || d.type !== "equipment" || I.count(p, id) < 1) return;
    p.equip[d.slot] = id;
    if (d.style && LS()) LS().recordItem(p, d, "equip", 0.45);
    S.addLog("You equip the " + d.name + ".", "dim", d.desc);
    S.save();
  }

  function unequipSlot(slot) {
    const p = S.p, id = p.equip[slot], d = id && I.def(id);
    if (!p.alive || !d) return;
    p.equip[slot] = null;
    S.addLog("You put away the " + d.name + ".", "dim");
    S.save();
  }

  function refineItem(id) {
    const p = S.p, d = I.def(id), R = B.equipment.refine;
    if (!p.alive || p.pending || !d || d.type !== "equipment" || I.count(p, id) < 1) return;
    p.refine = p.refine || {};
    const lv = I.refineLevel(p, id), cost = I.refineCost(p, id);
    if (lv >= R.max || p.gold < cost) return;
    p.gold -= cost;
    if (U.chance(I.refineChance(p, id))) { p.refine[id] = lv + 1; S.addLog("The smith works the " + d.name + " to +" + (lv + 1) + ".", "good", "Gold -" + cost); }
    else S.addLog("The refining fails; the metal is spoiled but not lost. (" + cost + " gold)", "bad");
    S.save();
  }

  function sellItem(id) {
    const p = S.p, d = I.def(id);
    if (!p.alive || p.pending || !d || d.type !== "equipment" || I.count(p, id) < 1) return;
    if (I.count(p, id) === 1 && p.equip[d.slot] === id) return;
    const g = I.sellPrice(p, d);
    I.add(p, id, -1); p.gold += g;
    if (!I.count(p, id) && p.refine) delete p.refine[id];
    S.addLog("You sell the " + d.name + " for " + g + " gold.", "dim");
    S.save();
  }

  function equipBest() {
    const p = S.p;
    if (!p.alive) return;
    I.SLOTS.forEach(slot => { const id = I.bestFor(p, slot); if (id) p.equip[slot] = id; });
    S.addLog("You put on your best gear.", "dim");
    S.save();
  }

  const canBuy = (p, d) => {
    const pr = d && d.price > 0 ? I.buyPrice(p, d) : 0;
    return !!d && p.alive && !p.pending && pr > 0 && p.gold >= pr && p.realm >= (d.minRealm || 0) && !(d.type === "equipment" && I.count(p, d.id) > 0);
  };

  function buyItem(id) {
    const p = S.p, d = I.def(id);
    if (!canBuy(p, d)) return;
    const pr = I.buyPrice(p, d);
    p.gold -= pr;
    I.add(p, id, 1);
    if (d.style && LS()) LS().recordItem(p, d, "market", 0.35);
    S.addLog("You buy a " + d.name + " at the market.", "dim", "Gold -" + pr);
    S.save();
  }

  /* ---------- death ---------- */
  function deathCause(p) {
    if (p.deathCause) return p.deathCause;
    if (p.stats.health <= 0) return p.age > p.lifespan * B.oldAge.start ? "Died of old age" : "Succumbed to wounds and exhaustion";
    if (p.age >= p.lifespan) return "Died of old age";
    return null;
  }
  const isDead = p => !!deathCause(p);

  function checkDeath() {
    const p = S.p;
    if (!p.alive) return;
    const cause = deathCause(p);
    if (cause) {
      if (SA() && SA().intercept(p)) return;
      p.deathCause = cause; endLife();
    }
  }

  // Step down on your own terms and pass the bloodline on. Needs at least one child.
  function retire() {
    const p = S.p;
    if (!p.alive || p.pending || !p.children.length || p.age < 30) return;
    p.retired = true;
    p.deathCause = "Retired from the world and passed on the legacy";
    endLife();
  }

  function endLife() {
    const p = S.p;
    p.alive = false; p.pending = null;
    p.karmaGain = G.karma.payout(p.highest, p.age, p.stats.karma, p.retired);
    S.meta.karma += p.karmaGain;
    S.addLog(p.retired ? "You step away from the world and leave your legacy to the next generation." : "Your life comes to an end: " + p.deathCause + ".", p.retired ? "good" : "bad");
    S.save();
  }

  G.engine = {
    finishBattle, battleAct, battleAuto, passiveQi, breakChance, breakCap, canMeditate, failDamageRange, bestPill, isBreakthroughReady, breakthroughIsRisky, canSeclude, eventById, eligibleEvents, storyletStats,
    ageUp, seclude, meditate, choose, social, activity, breakthrough, checkDeath, retire,
    useItem, equipItem, unequipSlot, buyItem, canBuy,
    refineItem, sellItem, equipBest,
    strategyToggle: id => { const p = S.p; if (!p.alive || p.pending) return; if (G.strategies.equipped(p).includes(id)) G.strategies.unequip(p, id); else G.strategies.equip(p, id); S.save(); },
    skillToggle: id => { const p = S.p; if (!p.alive) return; G.strategies.toggleSkill(p, id); S.save(); },
    raidPress: () => { const p = S.p; if (p.alive && p.raid && p.pending === G.raids.PENDING) { G.raids.press(p); checkDeath(); if (p.alive && p.raid && !p.pending && !p.battle) p.pending = G.raids.PENDING; S.save(); } },
    raidRetreat: () => { const p = S.p; if (p.alive && p.raid && p.pending === G.raids.PENDING) { G.raids.retreat(p); nextQueued(p); S.save(); } },
    takeManual: i => {
      const p = S.p;
      if (!p.alive || p.pending !== "__manuals__") return;
      const m = G.paths.takeOffer(p, i);
      if (m) S.addLog("You accept and take up " + m.name + ".", "good", G.items.modText(m.mods));
      p.manualOffer = null; p.pending = null; nextQueued(p); S.save();
    },
    declineManuals: () => {
      const p = S.p;
      if (!p.alive || p.pending !== "__manuals__") return;
      S.addLog("You refuse the manual and keep your slot free for something else.", "event");
      p.manualOffer = null; p.pending = null; nextQueued(p); S.save();
    },
    acceptOffer: i => { const p = S.p; if (p.alive && p.pending === G.tournament.PENDING) { G.tournament.accept(p, i); nextQueued(p); S.save(); } },
    declineOffers: () => { const p = S.p; if (p.alive && p.pending === G.tournament.PENDING) { G.tournament.decline(p); nextQueued(p); S.save(); } },
    tameAccept: () => { const p = S.p; if (p.alive && p.pending === "__tame__") { G.raids.tameAccept(p); checkDeath(); nextQueued(p); S.save(); } },
    tameDecline: () => { const p = S.p; if (p.alive && p.pending === "__tame__") { G.raids.tameDecline(p); checkDeath(); nextQueued(p); S.save(); } },
    snatchAccept: () => { const p = S.p; if (p.alive && SA() && SA().acceptSnatch(p)) { checkDeath(); nextQueued(p); S.save(); } },
    snatchDecline: () => { const p = S.p; if (p.alive && SA() && SA().declineSnatch(p)) { nextQueued(p); S.save(); } },
    eggCreate: site => { const p = S.p; if (p.alive && SA() && SA().createEgg(p, site)) { checkDeath(); S.save(); } },
    eggMove: (idx, site) => { const p = S.p; if (p.alive && SA() && SA().moveEgg(p, idx, site)) S.save(); },
    hostEnter: id => { const p = S.p; if (p.alive && SA() && SA().enterHost(p, id)) { checkDeath(); S.save(); } },
    hostSpectate: () => { const p = S.p; if (p.alive && SA() && SA().hostYear(p)) { if (!p.pending) nextQueued(p); checkDeath(); S.save(); } },
    hostDrop: () => { const p = S.p; if (p.alive && SA() && SA().hosted(p) && SA().rebuild(p, false)) { checkDeath(); nextQueued(p); S.save(); } },
    toggleProhibit: () => { const p = S.p; if (p.alive && !p.pending && PA.toggleProhibit(p)) S.save(); },
    prohibitPurge: () => { const p = S.p; if (p.alive && !p.pending && PA.prohibitPurge(p)) S.save(); },
    drawArmory: id => { const p = S.p; if (p.alive && PA.drawArmory(p, id)) { S.addLog("You draw " + PA.drawnArmory(p).name + " from your Imperial spatial storage.", "dim"); S.save(); } },
    releaseBeast: idx => { const p = S.p; if (p.alive) { PA.releaseBeast(p, idx); S.save(); } },
    inspectReality: () => { const p = S.p; if (p.alive && !p.pending && p.realityTrap && p.realityTrap.active) { p.pending = "__illusion__"; S.save(); } },
    solveIllusion: kind => {
      const p = S.p;
      if (!p.alive || p.pending !== "__illusion__" || !p.realityTrap) return;
      const tr = p.realityTrap;
      p.pending = null;
      if (kind === tr.clueKind) {
        p.realityTrap = null;
        setValue(p, "intelligence", current(p, "intelligence") + 8);
        setValue(p, "mind", current(p, "mind") + 6);
        const healAmt = Math.max(1, Math.round(10 * ST().hpScale(p)));
        setValue(p, "health", p.stats.health + healAmt);
        S.addLog("You pinpoint the flaw in the false world and shatter " + tr.foeName + "'s layered illusion!", "good", "Intelligence +8, Mind +6, Hearts +" + ST().fmt(healAmt));
      } else {
        const dmgAmt = Math.max(1, Math.round(15 * ST().hpScale(p)));
        setValue(p, "health", p.stats.health - dmgAmt);
        S.addLog("That was not the flaw—the virtual world tightens around your mind!", "bad", "Hearts -" + ST().fmt(dmgAmt));
        checkDeath();
      }
      nextQueued(p);
      S.save();
    },
    negotiate, applyEffects, buyPath, canBuyPath, pickPathSkill, mergePaths, cureStatus,
    doMission, promotionTrial, canSectAct,
    schoolStudy: () => { const p = S.p; if (G.school && G.school.study(p)) { checkDeath(); S.save(); } },
    schoolSlack: () => { const p = S.p; if (G.school && G.school.slack(p)) { checkDeath(); S.save(); } },
    schoolSpar: () => { const p = S.p; if (G.school && G.school.spar(p)) { checkDeath(); S.save(); } },
    schoolGroom: () => { const p = S.p; if (G.school && G.school.groom(p)) { checkDeath(); S.save(); } },
    schoolBully: () => { const p = S.p; if (G.school && G.school.bullyYard(p)) { checkDeath(); S.save(); } },
    schoolJoinClub: id => { const p = S.p; if (G.school && G.school.joinClub(p, id)) S.save(); },
    schoolFoundClub: (nm, fid) => { const p = S.p; if (G.school && G.school.foundClub(p, nm, fid)) S.save(); },
    schoolClubAct: () => { const p = S.p; if (G.school && G.school.clubActivity(p)) { checkDeath(); S.save(); } },
    schoolQuiz: (lid, idx) => { const p = S.p; if (G.school && G.school.answerQuiz(p, lid, idx)) S.save(); },
    schoolTrack: tid => { const p = S.p; if (G.school && G.school.chooseTrack(p, tid)) S.save(); },
    schoolPeer: (pid, kind) => { const p = S.p; if (G.school && G.school.peerAct(p, pid, kind)) { checkDeath(); S.save(); } },
    schoolStaff: (sid, kind) => { const p = S.p; if (G.school && G.school.staffAct(p, sid, kind)) { checkDeath(); S.save(); } },
    schoolTeacher: kind => { const p = S.p; if (G.school && G.school.teacherAct(p, kind)) S.save(); }
  };
})();
