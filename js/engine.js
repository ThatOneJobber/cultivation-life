/* Game rules: aging, events, choices, items, breakthroughs, death. No DOM access, so
   the same code runs in the browser and in Node (see tools/simulate.js).
   Tunable numbers live in data/balance.json. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, S = G.state, U = G.util, C = G.cond, I = G.items, T = G.tech, X = G.sects, F = G.family;
  const B = D.balance;

  const NUM_KEYS = ["health", "intelligence", "luck", "karma", "qi", "gold", "lifespan", "merit", "bond"];
  const LABEL = { health: "Health", intelligence: "Intelligence", luck: "Luck", karma: "Karma", qi: "Qi", gold: "Gold", lifespan: "Lifespan", merit: "Merit", bond: "Bond" };
  const NEG_IS_BAD = ["health", "intelligence", "luck", "karma", "qi", "lifespan", "merit", "bond"];

  const eventById = id => D.events.find(e => e.id === id);
  const lastRealm = () => D.realms.length - 1;
  const eff = (p, k) => C.value(p, k); // stat including equipment bonuses

  /* ---------- derived numbers ---------- */
  function passiveQi(p) {
    if (p.age < 6 || !T.hasMethod(p)) return 0; // with no method at all, nothing stirs
    return Math.round((3 + p.realm * 6) * D.roots[p.root].mult * (1 + eff(p, "intelligence") / 250) * (1 + I.mod(p, "qiMult")));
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
    const c = b.base + eff(p, "intelligence") / 300 + eff(p, "luck") / 400 +
      D.roots[p.root].brk - p.realm * b.raw + I.mod(p, "breakBonus") + pillBonus(p, bestPill(p));
    return U.clamp(c, b.floor, breakCap(p));
  }

  // The worst a failed breakthrough can hurt right now.
  const failDamageRange = p => [B.breakthrough.failDamageMin + p.realm * B.breakthrough.failDamagePerRealm, B.breakthrough.failDamageMax + p.realm * B.breakthrough.failDamagePerRealm];

  function isBreakthroughReady(p) {
    const need = D.realms[p.realm].need;
    return need != null && p.qi >= need;
  }

  const canMeditate = p => p.alive && !p.pending && !p.meditated && p.age >= 3 && T.hasMethod(p);
  const canSeclude = p => p.alive && !p.pending && p.age >= 6 && !isBreakthroughReady(p) && T.hasMethod(p);

  // True when a failed breakthrough could kill the character right now.
  const breakthroughIsRisky = p => p.stats.health <= failDamageRange(p)[1];

  // Armor: reduces a damage amount (positive number) by the player's guard.
  const guarded = (p, dmg) => { const g = I.mod(p, "guard"); return g ? Math.max(1, Math.round(dmg * (1 - g))) : dmg; };

  /* ---------- events ---------- */
  function eligibleEvents(p) {
    return D.events.filter(e => !e.mission &&
      p.age >= (e.minAge ?? 0) && p.age <= (e.maxAge ?? 999) &&
      p.realm >= (e.minRealm ?? 0) && p.realm <= (e.maxRealm ?? 99) &&
      !(e.once && U.hasOwn(p.flags, "seen_" + e.id)) &&
      C.testAll(p, e.if) && (!e.with || G.people.candidates(p, e.with).length > 0));
  }

  function pickFrom(pool) {
    let r = U.random() * pool.reduce((s, e) => s + (e.weight || 1), 0);
    for (const e of pool) { r -= e.weight || 1; if (r <= 0) return e; }
    return pool[pool.length - 1];
  }
  function pickEvent(p) {
    const pool = eligibleEvents(p);
    return pool.length ? pickFrom(pool) : null;
  }

  // Starts the event that was waiting behind the last one (if it still makes sense).
  function nextQueued(p) {
    if (!p.queued || !p.alive || p.pending) return;
    const ev = eventById(p.queued) && eventById(p.queued).mission ? eventById(p.queued) : eligibleEvents(p).find(e => e.id === p.queued);
    p.queued = null;
    if (ev) startEvent(p, ev);
  }

  function startEvent(p, ev) {
    p.pending = ev.id;
    p.eventCount++;
    if (ev.once) p.flags["seen_" + ev.id] = p.age;
    p.withNpc = null;
    if (ev.with) G.people.bindEvent(p, ev);
    S.addLog(G.people.fill(p, ev.text), "event");
  }

  // Probability of one outcome: base chance + stat scaling + conditional bonuses.
  function outcomeChance(o, p) {
    if (o.chance === undefined) return 1;
    let c = o.chance;
    if (o.scale) for (const k in o.scale) c += C.value(p, k) * o.scale[k];
    if (o.bonus) for (const b of o.bonus) if (C.testAll(p, b.if)) c += b.add;
    return U.clamp(c, 0.01, 0.99);
  }

  // Outcomes are tried in order; the first one whose "if" holds and whose roll succeeds wins.
  function resolveOutcome(p, choice) {
    for (const o of choice.outcomes) {
      if (!C.testAll(p, o.if)) continue;
      if (o.chance === undefined || U.random() < outcomeChance(o, p)) return o;
    }
    return { text: "Nothing much happens." };
  }

  /* ---------- effects ---------- */
  const isStat = k => C.STAT_NAMES.includes(k);
  const current = (p, k) => (isStat(k) ? p.stats[k] : k === "bond" ? F.bond(p) : p[k]);
  function setValue(p, k, v) {
    if (isStat(k)) p.stats[k] = U.clamp(v, 0, 100);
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
  const applyOutcome = (p, o) => applyEffects(p, o.npc ? Object.assign({}, o.effects, { npc: o.npc }) : o.effects, o.text);

  function applyEffects(p, fx, text) {
    fx = fx || {};
    if (fx.meet) G.people.meet(p, fx.meet);
    text = G.people.fill(p, text);
    const deltas = {};
    const promoBefore = X.promotion(p);
    const family = [];
    if (fx.partner && !p.partner) { const pt = F.addPartner(p, fx.partner); family.push(pt.name + " is now your " + (pt.cultivator ? "dao companion" : "partner")); }
    if (fx.child) { const c = F.addChild(p); if (c) family.push("child " + c.name + " born (" + D.roots[c.root].name + " root, talent " + c.talent + ")"); }
    if (fx.trainChild) { const c = F.trainChild(p, fx.trainChild); if (c) family.push(c.name + "'s talent " + (fx.trainChild > 0 ? "+" : "") + fx.trainChild); }
    for (const k of NUM_KEYS) {
      if (fx[k] === undefined || (k === "merit" && !p.sect) || (k === "bond" && !p.partner)) continue;
      let amount = resolveValue(fx[k], p, k);
      if (k === "karma" && amount) amount = G.karma.flow(amount);
      if (k === "merit" && amount > 0 && p.onMission) amount = Math.max(1, Math.round(amount * B.sect.missionMerit));
      if (k === "qi" && amount > 0 && !T.hasMethod(p)) amount = 0; // no method, nothing to absorb it
      if (k === "health" && amount < 0) amount = -guarded(p, -amount);
      const before = current(p, k);
      setValue(p, k, before + amount);
      const d = current(p, k) - before;
      if (d) deltas[k] = d;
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
    const tryLearn = id => {
      if (!T.def(id) || T.known(p, id)) return;
      if (!T.chosenBy(p, id)) { refused.push(T.def(id).name); return; }
      if (T.learn(p, id)) learned.push({ name: T.def(id).name, worn: p.techEquip.includes(id) });
    };
    if (fx.learn) fx.learn.forEach(tryLearn);
    if (fx.learnPath) {
      const pid = fx.learnPath === "random" ? G.paths.randomPath(p) : typeof fx.learnPath === "object" ? G.paths.randomPath(p, fx.learnPath) : fx.learnPath;
      if (pid && G.paths.learn(p, pid)) learned.push({ name: G.paths.def(pid).name + " (cultivation path)", worn: true });
      else if (pid) refused.push(G.paths.def(pid).name + " (" + G.paths.whyNot(p, pid) + ")");
    }
    if (fx.learnRandom) { const id = T.randomArt(p, fx.learnRandom); if (id) tryLearn(id); }
    const forgot = [];
    if (fx.forget) {
      const ids = fx.forget === "all" ? Object.keys(p.tech) : fx.forget.filter(id => T.known(p, id));
      ids.forEach(id => { forgot.push(T.def(id).name); delete p.tech[id]; });
      p.techEquip = p.techEquip.filter(id => T.known(p, id));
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
    if (fx.raid && p.alive && !fx.die) G.raids.start(p, fx.raid);
    if (fx.raidStep) G.raids.step(p, fx.raidStep);
    if (fx.status) G.status.add(p, fx.status);
    if (fx.cureStatus) { if (fx.cureStatus === "all") (p.status || []).slice().forEach(s => G.status.remove(p, s.id)); else G.status.remove(p, fx.cureStatus); }
    if (fx.detox) p.toxin = Math.max(0, (p.toxin || 0) - fx.detox);
    if (fx.leaveSect) X.leave(p);
    if (fx.losePartner && p.partner) { family.push(p.partner.name + " is gone"); p.partner = null; p.flags.widowed = p.age; }
    if (fx.npc) G.people.apply(p, fx.npc).forEach(s => family.push(s));
    if (fx.meet && p.withNpc) { const n = G.people.cur(p); if (n) family.push("You meet " + n.name + " (" + G.data.people.relations[n.rel].label.toLowerCase() + ")"); }
    if (fx.next && p.alive && !fx.die) p.queued = fx.next;
    if (fx.die) p.deathCause = fx.die;

    const keys = Object.keys(deltas);
    const bad = !!fx.die || forgot.length > 0 || NEG_IS_BAD.some(k => deltas[k] < 0);
    const good = keys.some(k => deltas[k] > 0) || gained.some(g => g.n > 0) || learned.length > 0;
    if (forgot.length && !good) { /* losing an art is a bad outcome */ }
    const cls = fx.die ? "bad" : bad && !good ? "bad" : good && !bad ? "good" : "";
    const parts = keys.map(k => LABEL[k] + " " + (deltas[k] > 0 ? "+" : "") + deltas[k])
      .concat(gained.map(g => (g.n > 0 ? "+" : "") + g.n + " " + g.name))
      .concat(family)
      .concat(learned.map(l => "Learned " + l.name + (l.worn ? "" : " (no free slot, see Arts)")))
      .concat(refused.map(n => /\(/.test(n) ? n : n + " did not choose you"))
      .concat(forgot.map(n => "Lost " + n));
    S.addLog(text || "Nothing much happens.", cls, parts.join(", "));
    if (fx.battle && p.alive && !fx.die) { G.battle.start(p, fx.battle); G.battle.auto(p); } // battles always play out by themselves, using your learned skills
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
    const lost = Math.min(p.merit || 0, Math.round((B.sect.dutyMerit + B.sect.dutyPerRank * rank) * missed * (1 + 0.5 * (streak - 1))));
    const hp = Math.min(p.stats.health - 10, Math.min(30, Math.round((2 + rank / 2) * streak * missed)));
    p.merit -= lost;
    p.stats.health -= Math.max(0, hp);
    S.addLog("You neglected your compulsory sect duty" + (missed > 1 ? " (" + missed + " tasks)" : "") + (streak > 1 ? ", " + streak + " years running" : "") + ".", "bad", [lost ? "Merit -" + lost : "", hp > 0 ? "Health -" + hp + " (the sect punishes you)" : ""].filter(Boolean).join(", "));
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
    const gold = es.land * 14, merit = es.land * 2 + es.disciples * 4;
    p.gold += gold; p.merit += merit;
    S.addLog("Your holdings pay out: " + [gold ? gold + " gold" : "", merit ? merit + " merit" : ""].filter(Boolean).join(", ") + ".", "good");
    if (es.disciples && U.chance(0.05 * es.disciples)) {
      const r = U.random();
      if (r < 0.4) { es.disciples--; p.stats.karma = U.clamp(p.stats.karma + 2, 0, 100); p.gold += 80; S.addLog("One of your disciples breaks through and leaves to make their name. They send you a generous gift.", "good", "Gold +80, Karma +2"); }
      else if (r < 0.75) { p.merit += 25; S.addLog("A disciple of yours wins the sect's small tournament, and your name is spoken in praise.", "good", "Merit +25"); }
      else { es.disciples--; p.merit = Math.max(0, p.merit - 30); S.addLog("A disciple of yours is caught stealing from the sect and runs. You are held responsible.", "bad", "Merit -30"); }
    }
    if (es.land && U.chance(0.06 * es.land)) { p.gold = Math.max(0, p.gold - 40); S.addLog("Bandits raid one of your sect farms.", "bad", "Gold -40"); }
  }

  function advanceYear(p, secluded, eventChance) {
    const missed = p.sect ? X.dutiesUndone(p) : 0, dutyUndone = missed > 0;
    p.age++;
    p.meditated = false; p.duty = false; p.social = 0; p.acts = 0; p.affairs = 0;
    if (p.toxin) p.toxin = Math.max(0, p.toxin - 8);
    const gain = Math.round(passiveQi(p) * (secluded ? B.seclusion.qiBonus : 1));
    p.qi += gain;
    const stipend = X.stipend(p);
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
    const change = old
      ? -Math.round(U.rand(B.oldAge.drainMin, B.oldAge.drainMax) * (1 - I.mod(p, "vitality")))
      : U.rand(B.regen.min, B.regen.max) + Math.round(p.realm * B.regen.perRealm);
    p.stats.health = U.clamp(p.stats.health + change + I.mod(p, "regen"), 0, 100);
    const ups = T.practice(p, secluded ? B.techniques.practice.seclusion : B.techniques.practice.year);
    G.paths.yearly(p, secluded);
    G.status.yearly(p);
    G.strategies.yearly(p);
    if (G.raids && !p.pending && !p.raid && p.age >= 14 && U.chance(G.data.dungeons.config.gateChance) && G.raids.eligible(p, true).length) G.raids.start(p, "gate");
    estateYearly(p);
    const ev = p.dutyEvent && p.sect ? eventById(p.dutyEvent) : G.tournament.due(p) ? eventById("tourney_start") : U.chance(eventChance !== undefined ? eventChance : secluded ? B.seclusion.eventChance : B.eventChance) ? pickEvent(p) : null;
    return { gain, stipend, event: ev, ups };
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
      if (U.chance(B.secondEventChance)) { const pool = eligibleEvents(p).filter(e => e.id !== r.event.id); if (pool.length) p.queued = pickFrom(pool).id; }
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
      total += r.gain; pay += r.stipend; n++; ups = ups.concat(r.ups);
      if (r.event) { ev = r.event; reason = "An event interrupts your seclusion."; break; }
      if (isDead(p)) break;
      if (isBreakthroughReady(p)) { reason = "You sense a breakthrough is near and emerge."; break; }
      if (p.stats.health < B.seclusion.stopBelowHealth) { reason = "Your body is weak, so you end the seclusion early."; break; }
    }
    S.addLog("You spend " + n + " year" + (n > 1 ? "s" : "") + " in seclusion." + (reason ? " " + reason : ""), "dim", "Qi +" + total + (pay ? ", Gold +" + pay : ""));
    logLevelUps(ups);
    if (ev) startEvent(p, ev);
    checkDeath(); S.save();
  }

  function meditate() {
    const p = S.p;
    if (!p.alive || p.pending || p.meditated) return;
    if (!T.hasMethod(p)) { S.addLog("You sit and breathe, but without a method of cultivation nothing stirs.", "dim", "You need a manual first"); S.save(); return; }
    p.meditated = true;
    const gain = Math.round((passiveQi(p) * 2 + U.rand(5, 15)) * (1 + I.mod(p, "meditation")));
    const risk = Math.max(0, B.meditation.riskChance - I.mod(p, "safety"));
    logLevelUps(T.practice(p, B.techniques.practice.meditate));
    if (U.chance(risk)) {
      const dmg = U.rand(B.meditation.riskDamageMin, B.meditation.riskDamageMax), half = Math.round(gain / 2);
      p.qi += half; p.stats.health = U.clamp(p.stats.health - dmg, 0, 100);
      S.addLog("Your qi deviates during meditation!", "bad", "Health -" + dmg + ", Qi +" + half);
      if (U.chance(0.25)) G.status.add(p, "qi_deviation");
    } else {
      p.qi += gain;
      S.addLog("You meditate deeply and absorb spiritual energy.", "good", "Qi +" + gain);
    }
    checkDeath(); S.save();
  }

  function choose(i) {
    const p = S.p;
    if (!p.alive || !p.pending) return;
    if (p.pending === G.battle.PENDING || p.pending === G.tournament.PENDING || p.pending === G.raids.PENDING) return; // a battle or an offer must be settled first
    const ev = eventById(p.pending);
    if (!ev) { p.pending = null; return; }
    const c = ev.choices[i];
    if (!c || !C.testAll(p, c.if)) return;
    const o = resolveOutcome(p, c);
    p.pending = null;
    applyOutcome(p, o);
    checkDeath();
    if (!p.pending) p.withNpc = null;
    nextQueued(p);
    if (!p.pending) p.onMission = false;
    S.save();
  }

  /* ---------- battles ---------- */
  // Called by Game.battle when a fight ends. The outcome comes from the event that started it.
  function finishBattle(p, result, b) {
    const sp = b.spec, foeD = G.battle.foeDefOf(b), name = b.foe.name;
    if (result === "lose") p.stats.health = sp.lethal ? 0 : Math.min(p.stats.health, B.battle.loseHealth);
    else p.stats.health = U.clamp(Math.round(b.me.startHealth * (1 - (1 - Math.min(1, b.me.hp / b.me.startHp)) * B.battle.woundShare)), 1, 100); // only part of the battle damage lasts
    p.pending = null;
    S.addLog("⚔ Battle with " + name + " (" + b.turn + " round" + (b.turn > 1 ? "s" : "") + "): " + (result === "win" ? "victory" : result === "lose" ? "defeat" : "you got away") + ".", "dim", "", b.log.slice());
    if (result === "win") {
      p.wins = (p.wins || 0) + 1;
      if (b.foe.realm > b.me.realm) p.flags.giantslayer = p.age;
      applyEffects(p, sp.win && sp.win.effects, (sp.win && sp.win.text) || "You defeat " + name + ".");
      if (foeD && foeD.loot) applyEffects(p, foeD.loot, "Spoils from " + name + ".");
    } else if (result === "lose") {
      p.losses = (p.losses || 0) + 1;
      if (sp.lethal) applyEffects(p, { die: "Slain by " + name }, (sp.lose && sp.lose.text) || name + " strikes you down.");
      else applyEffects(p, sp.lose && sp.lose.effects, (sp.lose && sp.lose.text) || "You are beaten senseless and left in the dirt.");
    } else {
      applyEffects(p, sp.flee && sp.flee.effects, (sp.flee && sp.flee.text) || "You get away, hurt and out of breath.");
    }
    G.strategies.afterBattle(p, result, b.foe.realm);
    p.battle = null; p.withNpc = null;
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
    const o = resolveOutcome(p, a);
    applyOutcome(p, o);
    checkDeath();
    if (!p.pending) p.withNpc = null;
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
    const o = resolveOutcome(p, a);
    applyOutcome(p, o);
    checkDeath();
    if (!p.pending) p.withNpc = null;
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
    else { const o = resolveOutcome(p, m); applyOutcome(p, o); }
    checkDeath();
    if (!p.pending) p.onMission = false;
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
      G.tournament.openWindow(p, "promotion");
      applyEffects(p, pr.next.reward && pr.next.reward.effects, "PROMOTED! You are now " + pr.next.name + " of the " + p.sect + ". " + (pr.next.reward ? pr.next.reward.text : ""));
    } else {
      const dmg = guarded(p, U.rand(bs.failHealthMin, bs.failHealthMax)), lost = Math.round(p.merit * bs.failMeritLoss);
      p.stats.health = U.clamp(p.stats.health - dmg, 0, 100);
      p.merit -= lost;
      S.addLog("You fail the trial. The examiners send you back to train.", "bad", "Health -" + dmg + ", Merit -" + lost);
    }
    checkDeath(); S.save();
  }

  function breakthrough() {
    const p = S.p;
    if (!p.alive || p.pending || !isBreakthroughReady(p)) return;
    const pill = bestPill(p);
    const chance = breakChance(p);
    if (pill) I.add(p, pill.id, -1);
    if (U.random() < chance) {
      const slotsBefore = T.slots(p);
      p.realm++; p.highest = Math.max(p.highest, p.realm); p.qi = 0;
      const bonus = D.realms[p.realm].life, heal = B.breakthrough.successHeal;
      p.lifespan += bonus;
      if (heal) p.stats.health = U.clamp(p.stats.health + heal, 0, 100);
      S.addLog("BREAKTHROUGH! You ascend to " + D.realms[p.realm].name + "!" + (pill ? " (" + pill.name + " aided you)" : ""), "good",
        "Lifespan +" + bonus + (heal ? ", Health +" + heal : ""));
      if (T.slots(p) > slotsBefore) S.addLog("Your understanding deepens: you can now hold " + T.slots(p) + " arts.", "good", "Open the Arts tab to equip");
    } else {
      const b = B.breakthrough, fr = failDamageRange(p);
      const dmg = guarded(p, U.rand(fr[0], fr[1]));
      const qiFrac = Math.min(b.failQiLossMax, b.failQiLoss + p.realm * b.failQiLossPerRealm);
      const lost = Math.floor(p.qi * qiFrac);
      const lifeLoss = p.realm >= 2 ? Math.round(U.rand(b.failLifeLoss[0], b.failLifeLoss[1]) * (1 + p.realm * b.failLifePerRealm)) : 0;
      p.stats.health = U.clamp(p.stats.health - dmg, 0, 100);
      p.qi -= lost; p.lifespan -= lifeLoss;
      let extra = "";
      const hd = b.heartDemon;
      if (p.realm >= hd.minRealm && U.random() < hd.chance + (p.realm - hd.minRealm) * hd.perRealm) {
        const w = U.rand(hd.loss[0], hd.loss[1]);
        p.stats.intelligence = U.clamp(p.stats.intelligence - w, 0, 100);
        extra = ", Intelligence -" + w + " (a heart demon takes hold)";
      }
      S.addLog("The breakthrough fails! Your meridians shudder." + (pill ? " (" + pill.name + " was wasted)" : ""), "bad",
        "Health -" + dmg + ", Qi -" + lost + (lifeLoss ? ", Lifespan -" + lifeLoss : "") + extra);
    }
    checkDeath(); S.save();
  }

  /* ---------- items ---------- */
  // Pills are poison in quantity: toxin builds with each pill, fades slowly, and too much kills.
  function addToxin(p, n) {
    p.toxin = Math.max(0, (p.toxin || 0) + n);
    const t = p.toxin;
    if (t >= 100) {
      if (U.chance(Math.min(1, (t - 90) / 40))) { p.deathCause = "Overdosed on pills"; S.addLog("Your qi convulses. The pills turn on you, and your body cannot clear them.", "bad"); }
      else { p.stats.health = Math.max(1, p.stats.health - 30); S.addLog("Your vision whites out. You survive the overdose by sheer luck.", "bad", "Health -30"); }
    } else if (t >= 70) { p.stats.health = Math.max(1, p.stats.health - 10); S.addLog("Your hands shake and black blood wells under your nails. Too many pills.", "bad", "Health -10"); }
    else if (t >= 45) S.addLog("Your meridians ache and your tongue tastes of metal. Stop taking pills for a while.", "dim");
  }

  /* ---------- cultivation paths ---------- */
  const canBuyPath = (p, id) => { const d = G.paths.def(id); return !!d && p.alive && !p.pending && d.kind === "base" && d.grade <= G.data.paths.config.shopMaxGrade && p.gold >= d.price && p.realm >= 1 && !G.paths.whyNot(p, id); };
  function buyPath(id) {
    const p = S.p, d = G.paths.def(id);
    if (!canBuyPath(p, id)) return;
    p.gold -= d.price;
    G.paths.learn(p, id);
    S.addLog("You buy the " + d.name + " for " + d.price + " gold. It is yours for life.", "good", d.desc);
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
    applyEffects(p, d.use, "You use a " + d.name + ".");
    if (d.tox) addToxin(p, d.tox);
    checkDeath(); S.save();
  }

  function equipItem(id) {
    const p = S.p, d = I.def(id);
    if (!p.alive || !d || d.type !== "equipment" || I.count(p, id) < 1) return;
    p.equip[d.slot] = id;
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
    const g = Math.floor((d.price || 20) * B.equipment.refine.sellShare * (1 + 0.5 * I.refineLevel(p, id)));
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

  const canBuy = (p, d) => !!d && p.alive && !p.pending && d.price > 0 && p.gold >= d.price && p.realm >= (d.minRealm || 0) && !(d.type === "equipment" && I.count(p, d.id) > 0);

  function buyItem(id) {
    const p = S.p, d = I.def(id);
    if (!canBuy(p, d)) return;
    p.gold -= d.price;
    I.add(p, id, 1);
    S.addLog("You buy a " + d.name + " at the market.", "dim", "Gold -" + d.price);
    S.save();
  }

  /* ---------- techniques ---------- */
  function equipTechnique(id) {
    const p = S.p;
    if (!p.alive || !T.equip(p, id)) return;
    S.addLog("You settle into the " + T.def(id).name + ".", "dim");
    S.save();
  }

  function unequipTechnique(id) {
    const p = S.p;
    if (!p.alive || !T.unequip(p, id)) return;
    S.addLog("You set aside the " + T.def(id).name + ".", "dim");
    S.save();
  }

  const canBuyTechnique = (p, d) => !!d && p.alive && !p.pending && d.price > 0 && p.gold >= T.price(d) &&
    !T.known(p, d.id) && p.realm >= (d.minRealm || 0) && (p.realm >= 1 || Object.keys(p.tech).length > 0); // nobody sells manuals to a bare mortal

  function buyTechnique(id) {
    const p = S.p, d = T.def(id);
    if (!canBuyTechnique(p, d)) return;
    p.gold -= T.price(d);
    T.learn(p, id);
    S.addLog("You buy and study the " + d.name + " manual.", "good", "Gold -" + T.price(d) + (p.techEquip.includes(id) ? "" : ", no free slot (see Arts)"));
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
    if (cause) { p.deathCause = cause; endLife(); }
  }

  // Step down on your own terms and pass the bloodline on. Needs at least one child.
  function retire() {
    const p = S.p;
    if (!p.alive || p.pending || !p.children.length) return;
    p.retired = true;
    p.deathCause = "Retired from the world and passed on the legacy";
    endLife();
  }

  function endLife() {
    const p = S.p;
    p.alive = false; p.pending = null;
    p.karmaGain = Math.round(p.highest * 12 + p.age / 10 + Math.max(0, p.stats.karma - 50) / 4 + (p.retired ? 10 : 0));
    S.meta.karma += p.karmaGain;
    S.addLog(p.retired ? "You step away from the world and leave your legacy to the next generation." : "Your life comes to an end: " + p.deathCause + ".", p.retired ? "good" : "bad");
    S.save();
  }

  G.engine = {
    finishBattle, battleAct, battleAuto, passiveQi, breakChance, breakCap, canMeditate, failDamageRange, bestPill, isBreakthroughReady, breakthroughIsRisky, canSeclude, eventById, eligibleEvents,
    ageUp, seclude, meditate, choose, social, activity, breakthrough, checkDeath, retire,
    useItem, equipItem, unequipSlot, buyItem, canBuy,
    equipTechnique, unequipTechnique, buyTechnique, canBuyTechnique,
    refineItem, sellItem, equipBest,
    strategyToggle: id => { const p = S.p; if (!p.alive || p.pending) return; if (G.strategies.equipped(p).includes(id)) G.strategies.unequip(p, id); else G.strategies.equip(p, id); S.save(); },
    skillToggle: id => { const p = S.p; if (!p.alive) return; G.strategies.toggleSkill(p, id); S.save(); },
    raidPress: () => { const p = S.p; if (p.alive && p.raid && p.pending === G.raids.PENDING) { G.raids.press(p); checkDeath(); if (p.alive && p.raid && !p.pending && !p.battle) p.pending = G.raids.PENDING; S.save(); } },
    raidRetreat: () => { const p = S.p; if (p.alive && p.raid && p.pending === G.raids.PENDING) { G.raids.retreat(p); S.save(); } },
    acceptOffer: i => { const p = S.p; if (p.alive && p.pending === G.tournament.PENDING) { G.tournament.accept(p, i); S.save(); } },
    declineOffers: () => { const p = S.p; if (p.alive && p.pending === G.tournament.PENDING) { G.tournament.decline(p); S.save(); } },
    negotiate, applyEffects, buyPath, canBuyPath, pickPathSkill, mergePaths, cureStatus,
    doMission, promotionTrial, canSectAct
  };
})();
