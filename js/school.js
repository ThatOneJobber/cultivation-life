/* Academy / School system (ages 6-17): curriculum lore & quizzes, full BitLife-style
   faculty (Principal, Vice Principal, Clerk, Teachers) & Student List (8 peers),
   Higurashi-inspired clubs (join or found), bullying/being bullied, school festivals,
   and Age-16 specialization tracks (Sect Prep, Merchant Union Prep, Imperial Exams).
   No DOM access. Definitions live in data/school.json. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, U = G.util;
  const SD = () => D.school;
  const cfg = () => SD().config;

  const isActive = p => !!(p && p.alive && p.school && p.school.enrolled && !p.school.graduated && p.age >= cfg().startAge && p.age < cfg().gradAge);
  const actsLeft = p => (isActive(p) ? Math.max(0, cfg().actsPerYear - (p.school.acts || 0)) : 0);
  const gradeLetter = g => (g >= 90 ? "S" : g >= 80 ? "A" : g >= 65 ? "B" : g >= 50 ? "C" : g >= 35 ? "D" : "F");

  function rawPower(p) {
    if (!p || !G.stats) return 0;
    const b = G.stats.get(p, "body"), st = G.stats.get(p, "steel"), pr = G.stats.get(p, "proficiency");
    const eq = G.items ? Math.max(0, G.items.mod(p, "power")) : 0;
    return Math.round((b + st + pr) / 3 + eq + (p.realm || 0) * 35);
  }

  function fullName(gender) {
    const names = D.people ? D.people.names : { male: ["Wei", "Jun", "Hao", "Chen", "Lei"], female: ["Mei", "Lan", "Xia", "Yan", "Ling"], family: ["Li", "Wang", "Zhang", "Liu", "Chen", "Zhou"] };
    return U.pick(names.family) + " " + U.pick(gender === "female" ? names.female : names.male);
  }

  function charStats(realm, opts) {
    opts = opts || {};
    const base = 35 + realm * 55;
    const b = Math.round((opts.body ?? (base + U.rand(0, 35))));
    const m = Math.round((opts.mind ?? (base + U.rand(0, 35))));
    const intel = Math.round((opts.intelligence ?? (base + U.rand(5, 42))));
    const cha = Math.round((opts.charisma ?? (30 + realm * 30 + U.rand(0, 45))));
    const soc = Math.round((opts.social ?? (30 + realm * 25 + U.rand(0, 45))));
    const lks = Math.round((opts.looks ?? U.rand(30, 88)));
    const lck = Math.round((opts.luck ?? U.rand(25, 75)));
    const stl = Math.round((opts.steel ?? (base + U.rand(0, 40))));
    const riv = Math.round((opts.river ?? (25 + realm * 25 + U.rand(0, 40))));
    const prf = Math.round((opts.proficiency ?? (base + U.rand(0, 40))));
    const inf = Math.round((opts.influence ?? (15 + realm * 40 + U.rand(0, 35))));
    const krm = Math.round((opts.karma ?? U.rand(35, 72)));
    const pow = Math.round((opts.power ?? ((b + stl + prf) / 3 + realm * 35)));
    return { body: b, mind: m, intelligence: intel, charisma: cha, social: soc, looks: lks, luck: lck, steel: stl, river: riv, proficiency: prf, influence: inf, karma: krm, power: pow };
  }

  function peerStatus(peer) {
    const st = ["Enrolled"];
    if ((peer.grade || 0) >= 85) st.push("Honors");
    if (peer.club) st.push(peer.club + " Club");
    if (peer.sweetheart) st.push("Sweetheart");
    if (peer.fearsYou) st.push("Intimidated");
    return st;
  }

  function makeStaff() {
    const subs = SD().subjects || ["Classics & Rhetoric", "Swordsmanship & Drill", "Spirit & Pill Lore"];
    const traits = D.people ? D.people.traits : ["stern", "kind", "clever", "proud"];
    const pickTrait = () => U.pick(traits);
    const prRealm = U.chance(0.45) ? 1 : 0;
    const vpRealm = U.chance(0.6) ? 1 : 0;
    const mk = (id, role, label, subject, name, age, realm, rapport, strict, bonus) => {
      const gender = U.chance(0.5) ? "male" : "female";
      const cult = realm > 0;
      return {
        id, role, label, subject, name: name(gender), gender, age,
        lifespan: cult ? U.rand(110, 145) : U.rand(65, 84),
        cultivator: cult, realm,
        methods: cult && G.paths ? G.paths.npcMethods(realm) : [],
        trait: pickTrait(),
        status: ["Faculty", cult ? "Cultivator" : "Mortal", strict >= 70 ? "Strict" : "Approachable"],
        stats: charStats(realm, bonus),
        rapport, strict
      };
    };
    const staff = [
      mk("principal", "principal", "Principal", "Academy Administration", g => "Principal " + fullName(g), U.rand(46, 66), prRealm, U.rand(42, 62), U.rand(40, 85), { influence: U.rand(90, 140), charisma: U.rand(65, 95), intelligence: U.rand(70, 110) }),
      mk("vp", "vice_principal", "Vice Principal", "Discipline & Conduct", g => "Vice Principal " + fullName(g), U.rand(36, 56), vpRealm, U.rand(35, 58), U.rand(68, 95), { steel: U.rand(75, 115), influence: U.rand(65, 100) }),
      mk("clerk", "clerk", "Academy Clerk", "Ledgers, Passes & Club Grants", g => "Clerk " + fullName(g), U.rand(28, 52), 0, U.rand(48, 70), U.rand(25, 58), { social: U.rand(60, 95), river: U.rand(55, 85) })
    ];
    subs.forEach((subj, i) => {
      const title = U.pick(SD().teacherTitles || ["Preceptor", "Instructor"]);
      const cult = subj.includes("Sword") || subj.includes("Spirit") ? U.chance(0.75) : U.chance(0.25);
      const r = cult ? (U.chance(0.25) ? 2 : 1) : 0;
      staff.push(mk("t" + (i + 1), "teacher", "Teacher", subj, g => title + " " + fullName(g), U.rand(26, 54), r, U.rand(45, 68), U.rand(35, 80), subj.includes("Sword") ? { body: U.rand(70, 110), proficiency: U.rand(75, 115) } : { intelligence: U.rand(70, 110), mind: U.rand(65, 100) }));
    });
    return staff;
  }

  const PEER_POOL = [
    { title: "Best Pal", tag: "friend", bond: [56, 76] },
    { title: "Top Scorer", tag: "rival", bond: [24, 46], grade: [85, 98] },
    { title: "Yard Bully", tag: "bully", bond: [8, 22], grade: [28, 54], power: [46, 68] },
    { title: "Club Hopper", tag: "classmate", bond: [38, 62] },
    { title: "Quiet Bookworm", tag: "classmate", bond: [34, 58], grade: [72, 92] },
    { title: "Wealthy Heir", tag: "rival", bond: [20, 48] },
    { title: "Timid Junior", tag: "junior", bond: [42, 66] },
    { title: "Sword Prodigy", tag: "rival", bond: [28, 52], power: [55, 82], cultChance: 0.4 },
    { title: "Gossip Broker", tag: "classmate", bond: [38, 60] },
    { title: "Track Sprinter", tag: "classmate", bond: [40, 62] },
    { title: "Apothecary Apprentice", tag: "classmate", bond: [38, 60] },
    { title: "Sleepy Desk-Mate", tag: "friend", bond: [48, 68] },
    { title: "Transfer Student", tag: "classmate", bond: [30, 56], cultChance: 0.25 },
    { title: "Calligraphy Ace", tag: "classmate", bond: [36, 58], grade: [76, 94] },
    { title: "Lantern Painter", tag: "classmate", bond: [36, 60] },
    { title: "Canteen Regular", tag: "friend", bond: [45, 68] }
  ];

  function makeOnePeer(p, tmpl, id) {
    const clubList = (SD().clubs || []).map(c => c.name.split(" ")[0]);
    const traits = D.people ? D.people.traits : ["kind", "stern", "clever", "cheerful", "proud"];
    const gender = U.chance(0.5) ? "male" : "female";
    const cult = tmpl.cultChance && p.age >= 11 ? U.chance(tmpl.cultChance) : U.chance(0.08);
    const realm = cult ? 1 : 0;
    const lks = U.rand(28, 92);
    const grade = tmpl.grade ? U.rand(tmpl.grade[0], tmpl.grade[1]) : U.rand(42, 86);
    const st = charStats(realm, { looks: lks, power: tmpl.power ? U.rand(tmpl.power[0], tmpl.power[1]) : undefined });
    const peer = {
      id, name: fullName(gender), role: tmpl.tag, title: tmpl.title, gender,
      age: U.clamp((p.age || 6) + U.rand(-1, 2), cfg().startAge, cfg().gradAge - 1),
      lifespan: cult ? U.rand(105, 135) : U.rand(64, 84),
      cultivator: cult, realm,
      methods: cult && G.paths ? G.paths.npcMethods(realm) : [],
      trait: U.pick(traits),
      bond: U.rand(tmpl.bond[0], tmpl.bond[1]),
      looks: lks, grade, power: st.power, stats: st,
      club: U.chance(0.52) ? U.pick(clubList) : null,
      sweetheart: false, fearsYou: false
    };
    peer.status = peerStatus(peer);
    return peer;
  }

  function makePeers(p, count) {
    const n = count || 14;
    const pool = U.shuffle(PEER_POOL.slice(1));
    const picks = [PEER_POOL[0]].concat(pool).slice(0, n);
    return picks.map((t, i) => makeOnePeer(p, t, "sp" + (i + 1)));
  }

  function enroll(p) {
    if (!p || p.school) return;
    const staff = makeStaff();
    const leadT = staff.find(s => s.role === "teacher") || staff[0];
    p.school = {
      enrolled: true,
      graduated: false,
      name: p.age >= cfg().highAge ? "Qinghe High Academy" : "Qinghe Junior Hall",
      grade: U.clamp(Math.round(48 + (p.stats.intelligence - 45) * 0.4 + U.rand(-5, 8)), 25, 88),
      popularity: U.clamp(Math.round(38 + ((p.stats.social || 40) - 40) * 0.35 + U.rand(-4, 8)), 15, 85),
      acts: 0,
      club: null,
      track: null,
      lessonsDone: [],
      quizYear: -1,
      teacher: { name: leadT.name, rapport: leadT.rapport, strict: leadT.strict },
      staff,
      peers: makePeers(p)
    };
    G.state.addLog("You enroll at " + p.school.name + " (" + staff[0].name + ", " + leadT.name + "). Open the 🏫 School tab to interact with classmates & faculty, join or found a club, and prepare for age 16.", "sys");
  }

  function ensure(p) {
    if (!p) return;
    if (p.school === undefined) {
      if (p.age >= cfg().startAge && p.age < cfg().gradAge && !p.sect) enroll(p);
      else p.school = null;
      return;
    }
    if (!p.school) return;
    const sc = p.school;
    if (typeof sc.grade !== "number") sc.grade = 55;
    if (typeof sc.popularity !== "number") sc.popularity = 45;
    if (typeof sc.acts !== "number") sc.acts = 0;
    if (!Array.isArray(sc.lessonsDone)) sc.lessonsDone = [];
    if (!Array.isArray(sc.staff) || sc.staff.length < 4) sc.staff = makeStaff();
    sc.staff.forEach((s, i) => {
      if (!s.gender) s.gender = U.chance(0.5) ? "male" : "female";
      if (typeof s.age !== "number") s.age = s.role === "principal" ? U.rand(46, 65) : s.role === "vp" ? U.rand(36, 55) : U.rand(28, 52);
      if (typeof s.lifespan !== "number") s.lifespan = s.cultivator ? 120 : 75;
      if (s.cultivator === undefined) s.cultivator = !!(s.realm && s.realm > 0);
      if (typeof s.realm !== "number") s.realm = 0;
      if (!Array.isArray(s.methods)) s.methods = s.cultivator && G.paths ? G.paths.npcMethods(s.realm) : [];
      if (!s.trait) s.trait = D.people ? U.pick(D.people.traits) : "stern";
      if (!s.stats) s.stats = charStats(s.realm);
      if (!Array.isArray(s.status)) s.status = ["Faculty", s.cultivator ? "Cultivator" : "Mortal"];
    });
    if (!sc.teacher) { const t = sc.staff.find(x => x.role === "teacher") || sc.staff[0]; sc.teacher = { name: t.name, rapport: t.rapport, strict: false }; }
    if (!Array.isArray(sc.peers)) sc.peers = makePeers(p, 14);
    while (sc.peers.length < 14) {
      const used = new Set(sc.peers.map(x => x.title));
      const tmpl = PEER_POOL.find(t => !used.has(t.title)) || U.pick(PEER_POOL);
      sc.peers.push(makeOnePeer(p, tmpl, "sp" + (sc.peers.length + 1)));
    }
    sc.peers.forEach((x, idx) => {
      if (x.role === "crush") x.role = "classmate";
      if (x.title === "Crush") x.title = "Classmate";
      if (!x.title) x.title = x.role || "Classmate";
      if (typeof x.looks !== "number") x.looks = 45 + (idx * 5) % 40;
      if (typeof x.grade !== "number") x.grade = 60;
      if (typeof x.age !== "number") x.age = U.clamp((p.age || 8) + (idx % 3) - 1, cfg().startAge, cfg().gradAge - 1);
      if (typeof x.lifespan !== "number") x.lifespan = x.cultivator ? 115 : 75;
      if (x.cultivator === undefined) x.cultivator = !!(x.realm && x.realm > 0);
      if (typeof x.realm !== "number") x.realm = 0;
      if (!Array.isArray(x.methods)) x.methods = x.cultivator && G.paths ? G.paths.npcMethods(x.realm) : [];
      if (!x.trait) x.trait = D.people ? U.pick(D.people.traits) : "cheerful";
      if (!x.stats) x.stats = charStats(x.realm, { looks: x.looks, power: x.power });
      x.status = peerStatus(x);
    });
  }

  function addStat(p, key, delta) {
    if (!G.stats || !p.stats) return;
    const cur = p.stats[key] || 0;
    p.stats[key] = G.stats.clampStat(p, key, cur + delta);
  }

  function syncLeadTeacher(sc) {
    const t = (sc.staff || []).find(s => s.role === "teacher");
    if (t && sc.teacher) sc.teacher.rapport = t.rapport;
  }

  /* ---------- General BitLife-style School Actions ---------- */
  function checkAct(p) {
    if (!isActive(p)) return "You are not currently in school.";
    if (p.pending) return "Finish your current choice first.";
    if (actsLeft(p) <= 0) return "No school time left this year.";
    return "";
  }

  function study(p) {
    if (checkAct(p)) return false;
    const sc = p.school;
    sc.acts++;
    const gain = U.rand(5, 9) + (sc.teacher.rapport >= 70 ? 2 : 0);
    sc.grade = U.clamp(sc.grade + gain, 0, 100);
    sc.teacher.rapport = U.clamp(sc.teacher.rapport + 3, 0, 100);
    (sc.staff || []).forEach(s => { if (s.role === "teacher") s.rapport = U.clamp(s.rapport + 2, 0, 100); });
    addStat(p, "intelligence", 2.4);
    addStat(p, "mind", 2);
    G.state.addLog("You burn midnight oil over scrolls at " + sc.name + ".", "good", "Grades +" + gain + " (" + gradeLetter(sc.grade) + "), Intelligence +2.4, Mind +2");
    return true;
  }

  function slack(p) {
    if (checkAct(p)) return false;
    const sc = p.school;
    sc.acts++;
    const vp = (sc.staff || []).find(s => s.role === "vice_principal");
    if (U.chance(0.32)) {
      sc.grade = U.clamp(sc.grade - 5, 0, 100);
      sc.teacher.rapport = U.clamp(sc.teacher.rapport - 8, 0, 100);
      if (vp) vp.rapport = U.clamp(vp.rapport - 8, 0, 100);
      addStat(p, "steel", 1.5);
      G.state.addLog((vp ? vp.name : sc.teacher.name) + " catches you napping behind the classics rack and assigns courtyard sweeping.", "bad", "Grades -5, Staff Rapport -8");
    } else {
      sc.grade = U.clamp(sc.grade - 2, 0, 100);
      sc.popularity = U.clamp(sc.popularity + 6, 0, 100);
      addStat(p, "social", 2.5);
      addStat(p, "river", 2);
      G.state.addLog("You slip out of afternoon lecture with classmates to skip stones and swap wild rumors.", "dim", "Popularity +6, Social +2.5, River +2, Grades -2");
    }
    return true;
  }

  function spar(p) {
    if (checkAct(p)) return false;
    const sc = p.school;
    sc.acts++;
    addStat(p, "body", 2.5);
    addStat(p, "steel", 2.2);
    addStat(p, "proficiency", 2);
    sc.popularity = U.clamp(sc.popularity + 3, 0, 100);
    G.state.addLog("You trade wooden-blade bouts in the training courtyard until sunset.", "good", "Body +2.5, Steel +2.2, Proficiency +2, Popularity +3");
    return true;
  }

  function groom(p) {
    if (checkAct(p)) return false;
    const sc = p.school;
    sc.acts++;
    addStat(p, "looks", 2);
    addStat(p, "charisma", 2.5);
    addStat(p, "social", 2);
    sc.popularity = U.clamp(sc.popularity + 6, 0, 100);
    G.state.addLog("You neaten your robes, join academy tea circles, and charm half the courtyard.", "good", "Popularity +6, Looks +2, Charisma +2.5, Social +2");
    return true;
  }

  function bullyYard(p) {
    if (checkAct(p)) return false;
    const sc = p.school;
    sc.acts++;
    const vp = (sc.staff || []).find(s => s.role === "vice_principal");
    if (U.chance(0.28)) {
      sc.grade = U.clamp(sc.grade - 7, 0, 100);
      if (vp) vp.rapport = U.clamp(vp.rapport - 12, 0, 100);
      addStat(p, "ruthlessness", 3);
      addStat(p, "karma", -3);
      G.state.addLog("You corner a younger student only for " + (vp ? vp.name : sc.teacher.name) + " to catch you red-handed!", "bad", "Grades -7, Karma -3, Ruthlessness +3");
    } else {
      const g = U.rand(8, 22);
      p.gold += g;
      p.flags.schoolBully = p.age;
      addStat(p, "ruthlessness", 6);
      addStat(p, "steel", 1.8);
      addStat(p, "karma", -4);
      sc.popularity = U.clamp(sc.popularity - 2, 0, 100);
      sc.peers.forEach(x => { if (x.role === "friend" || x.role === "junior") x.bond = U.clamp(x.bond - 5, 0, 100); });
      G.state.addLog("You shake down timid juniors behind the ink-shed for pocket silver.", "bad", "Gold +" + g + ", Ruthlessness +6, Karma -4");
    }
    return true;
  }

  /* ---------- Faculty Interactions (Principal, Vice Principal, Clerk, Teachers) ---------- */
  function staffAct(p, staffId, kind) {
    if (checkAct(p)) return false;
    const sc = p.school, s = (sc.staff || []).find(x => x.id === staffId);
    if (!s) return false;
    sc.acts++;
    if (s.role === "principal") {
      if (kind === "appeal") {
        const ok = U.chance(0.45 + sc.grade * 0.003 + s.rapport * 0.003);
        if (ok) {
          s.rapport = U.clamp(s.rapport + 8, 0, 100);
          addStat(p, "influence", 5); addStat(p, "charisma", 3);
          p.gold += 15;
          G.state.addLog(s.name + " nods impressed by your bearing and grants a minor scholar's stipend.", "good", "Gold +15, Influence +5, Charisma +3");
        } else {
          s.rapport = U.clamp(s.rapport - 4, 0, 100);
          G.state.addLog(s.name + " waves you out briskly: 'Results speak louder than speeches.'", "dim", "Rapport -4");
        }
      } else if (kind === "essay") {
        s.rapport = U.clamp(s.rapport + 7, 0, 100);
        sc.grade = U.clamp(sc.grade + 3, 0, 100);
        addStat(p, "intelligence", 2); addStat(p, "charisma", 2);
        G.state.addLog("You submit a neatly brushed treatise to " + s.name + ", earning quiet praise.", "good", "Grades +3, Intelligence +2, Rapport +7");
      }
    } else if (s.role === "vice_principal") {
      if (kind === "report") {
        const b = sc.peers.find(x => x.role === "bully");
        s.rapport = U.clamp(s.rapport + 6, 0, 100);
        if (b) b.bond = U.clamp(b.bond - 10, 0, 100);
        addStat(p, "karma", 2); addStat(p, "influence", 2);
        G.state.addLog(s.name + " disciplines the courtyard bullies and commends your report.", "good", "Rapport +6, Karma +2, Bully Bond -10");
      } else if (kind === "volunteer") {
        s.rapport = U.clamp(s.rapport + 8, 0, 100);
        addStat(p, "steel", 2); addStat(p, "karma", 2);
        G.state.addLog("You serve a week as hall prefect under " + s.name + "'s iron glare.", "good", "Steel +2, Karma +2, Rapport +8");
      } else if (kind === "defy") {
        s.rapport = U.clamp(s.rapport - 12, 0, 100);
        sc.popularity = U.clamp(sc.popularity + 6, 0, 100);
        addStat(p, "steel", 4); addStat(p, "ruthlessness", 3);
        G.state.addLog("You refuse a petty rule in front of the hall! Students cheer while " + s.name + " fumes.", "event", "Popularity +6, Steel +4, Rapport -12");
      }
    } else if (s.role === "clerk") {
      if (kind === "errands") {
        const g = U.rand(12, 24);
        p.gold += g;
        s.rapport = U.clamp(s.rapport + 6, 0, 100);
        addStat(p, "social", 2);
        G.state.addLog("You help " + s.name + " sort tuition scrolls and run ink errands.", "good", "Gold +" + g + ", Social +2, Rapport +6");
      } else if (kind === "grant") {
        if (sc.club && (s.rapport >= 50 || U.chance(0.55))) {
          p.gold += 30;
          s.rapport = U.clamp(s.rapport + 3, 0, 100);
          addStat(p, "influence", 3);
          G.state.addLog(s.name + " stamps a club supply voucher for " + sc.club.name + "!", "good", "Gold +30, Influence +3");
        } else {
          s.rapport = U.clamp(s.rapport - 3, 0, 100);
          G.state.addLog(s.name + " taps the empty inkwell: 'Join a club and stay on good terms first.'", "dim");
        }
      } else if (kind === "gossip") {
        s.rapport = U.clamp(s.rapport + 5, 0, 100);
        addStat(p, "river", 2.5); addStat(p, "social", 2);
        G.state.addLog(s.name + " leans over the ledger and whispers rumors about sect scouts and town merchants.", "dim", "River +2.5, Social +2, Rapport +5");
      }
    } else {
      // Subject Teacher
      if (kind === "ask_hint") {
        s.rapport = U.clamp(s.rapport + 7, 0, 100);
        syncLeadTeacher(sc);
        sc.grade = U.clamp(sc.grade + 4, 0, 100);
        if (s.subject.includes("Sword")) { addStat(p, "body", 2); addStat(p, "proficiency", 2); }
        else if (s.subject.includes("Spirit")) { addStat(p, "mind", 2.5); addStat(p, "intelligence", 1.5); }
        else addStat(p, "intelligence", 2.5);
        G.state.addLog(s.name + " stays after " + s.subject + " to coach you directly.", "good", "Grades +4, Rapport +7");
      } else if (kind === "gift_tea") {
        if (p.gold >= 8) {
          p.gold -= 8;
          s.rapport = U.clamp(s.rapport + 12, 0, 100);
          syncLeadTeacher(sc);
          addStat(p, "charisma", 2);
          G.state.addLog("You bring roasted tea for " + s.name + " (8 gold).", "good", "Rapport +12, Charisma +2");
        } else {
          sc.acts--;
          return false;
        }
      } else if (kind === "prank") {
        if (U.chance(0.55)) {
          sc.popularity = U.clamp(sc.popularity + 7, 0, 100);
          addStat(p, "river", 3);
          G.state.addLog("Your soot-chalk trap sends " + s.name + " sneezing mid-sentence! Class erupts.", "event", "Popularity +7, River +3");
        } else {
          sc.grade = U.clamp(sc.grade - 6, 0, 100);
          s.rapport = U.clamp(s.rapport - 12, 0, 100);
          syncLeadTeacher(sc);
          G.state.addLog(s.name + " spots your prank instantly and doubles your essay load.", "bad", "Grades -6, Rapport -12");
        }
      }
    }
    return true;
  }

  /* ---------- Higurashi-inspired Clubs ---------- */
  const clubDef = id => (SD().clubs || []).find(c => c.id === id) || null;
  function joinClub(p, clubId) {
    ensure(p);
    if (!isActive(p) || p.pending) return false;
    const c = clubDef(clubId);
    if (!c) return false;
    p.school.club = { id: c.id, name: c.name, focus: c.id, founder: false, desc: c.desc };
    p.flags.schoolClubJoined = p.age;
    G.state.addLog("You join the " + c.name + "! " + c.desc, "good");
    return true;
  }

  function foundClub(p, customName, focusId) {
    ensure(p);
    if (!isActive(p) || p.pending) return false;
    const clean = String(customName || "").trim().slice(0, 32);
    const base = clubDef(focusId) || SD().clubs[0];
    const name = clean || ("Secret " + base.name.split(" ")[0] + " Club");
    p.school.club = { id: base.id, name, focus: base.id, founder: true, desc: "A custom student club you founded around " + base.tag.toLowerCase() + " and iron-clad after-school fun." };
    p.flags.clubFounder = p.age;
    p.school.popularity = U.clamp(p.school.popularity + 6, 0, 100);
    addStat(p, "influence", 4);
    addStat(p, "charisma", 3);
    G.state.addLog("You found the " + name + "! Curious classmates crowd the doorway to sign your charter.", "good", "Popularity +6, Influence +4, Charisma +3");
    return true;
  }

  function clubActivity(p) {
    if (checkAct(p) || !p.school.club) return false;
    const sc = p.school, cl = sc.club, def = clubDef(cl.focus || cl.id) || SD().clubs[0];
    sc.acts++;
    const msg = {
      game_club: "Your club clears the desks for outrageous Higurashi-style dice, bluffing, and penalty games—someone ends up wearing ink cat-whiskers at the front gate!",
      sparring_club: "Your club clashes wooden swords till the courtyard echoes with cheers and clacks.",
      alchemy_tea_club: "Your club brews roasted spirit-tea and tests strange honey pastries until sunset.",
      imperial_debate_club: "Your club stages fierce mock court debates with sharp wit and ink-stained sleeves.",
      occult_lore_club: "Your club passes lanterns around in the darkened hall trading secret legends of cultivation manuals and ancient cults."
    }[def.id] || "Your club holds a lively after-school gathering.";
    const fxParts = [];
    Object.keys(def.actBonus || {}).forEach(k => { addStat(p, k, def.actBonus[k]); fxParts.push(k + " +" + def.actBonus[k]); });
    sc.popularity = U.clamp(sc.popularity + 4, 0, 100);
    sc.peers.filter(x => x.role === "friend" || x.sweetheart || x.club === cl.name.split(" ")[0]).forEach(x => { x.bond = U.clamp(x.bond + 5, 0, 100); });
    G.state.addLog(cl.name + ": " + msg, "good", fxParts.join(", ") + ", Popularity +4");
    return true;
  }

  /* ---------- Interactive Curriculum Lessons & Tests ---------- */
  function answerQuiz(p, lessonId, optIdx) {
    ensure(p);
    if (!isActive(p)) return false;
    const sc = p.school, les = (SD().lessons || []).find(l => l.id === lessonId);
    if (!les || sc.lessonsDone.includes(lessonId)) return false;
    sc.lessonsDone.push(lessonId);
    if (optIdx === les.ans) {
      sc.grade = U.clamp(sc.grade + 6, 0, 100);
      addStat(p, "intelligence", 2.5);
      p.gold += 8;
      G.state.addLog("Exam Passed (" + les.title + "): Correct! " + sc.teacher.name + " marks an S on your scroll.", "good", "Grades +6, Intelligence +2.5, Gold +8");
    } else {
      sc.grade = U.clamp(sc.grade + 1, 0, 100);
      addStat(p, "intelligence", 0.5);
      G.state.addLog("Exam Reviewed (" + les.title + "): Not quite—the correct answer was '" + les.opts[les.ans] + "'. Lesson learned!", "dim", "Grades +1, Intelligence +0.5");
    }
    return true;
  }

  /* ---------- Age-16 Track Specialization ---------- */
  function availableTracks(p) {
    ensure(p);
    if (!p.school) return [];
    const sc = p.school, pow = rawPower(p);
    return (SD().tracks || []).map(t => {
      const okG = sc.grade >= t.minGrade, okP = pow >= t.minPower;
      const why = [];
      if (!okG) why.push("Needs Grade " + t.minGrade + "+ (" + Math.round(sc.grade) + ")");
      if (!okP) why.push("Needs Power " + t.minPower + "+ (" + pow + ")");
      return { def: t, ok: okG && okP && p.age >= cfg().trackAge, why: why.join(", ") };
    });
  }

  function chooseTrack(p, trackId) {
    ensure(p);
    if (!isActive(p) || p.age < cfg().trackAge || p.school.track) return false;
    const entry = availableTracks(p).find(x => x.def.id === trackId);
    if (!entry || !entry.ok) return false;
    p.school.track = trackId;
    if (trackId === "sect") { addStat(p, "steel", 6); addStat(p, "proficiency", 6); }
    else if (trackId === "merchant") { addStat(p, "social", 6); addStat(p, "charisma", 5); p.gold += 40; }
    else if (trackId === "imperial") { addStat(p, "intelligence", 8); addStat(p, "mind", 6); addStat(p, "influence", 8); }
    G.state.addLog("At age " + p.age + ", you enter the " + entry.def.name + " track! " + entry.def.perks, "good");
    return true;
  }

  /* ---------- BitLife Classmate Student Interactions ---------- */
  function peerAct(p, peerId, kind) {
    if (checkAct(p)) return false;
    const sc = p.school, peer = sc.peers.find(x => x.id === peerId);
    if (!peer) return false;
    sc.acts++;
    if (kind === "hangout") {
      peer.bond = U.clamp(peer.bond + 10, 0, 100);
      addStat(p, "social", 2);
      G.state.addLog("You spend after-school hours eating snacks and laughing with " + peer.name + ".", "good", peer.name + " Bond +10, Social +2");
    } else if (kind === "study") {
      peer.bond = U.clamp(peer.bond + 6, 0, 100);
      sc.grade = U.clamp(sc.grade + 4, 0, 100);
      addStat(p, "intelligence", 1.8);
      G.state.addLog("You and " + peer.name + " quiz each other on cultivation principles and history.", "good", "Grades +4, Intelligence +1.8, Bond +6");
    } else if (kind === "flirt") {
      const ok = U.chance(0.45 + Math.min(0.4, (G.stats.get(p, "looks") + G.stats.get(p, "charisma")) * 0.002 + peer.bond * 0.003));
      if (ok) {
        peer.bond = U.clamp(peer.bond + 14, 0, 100);
        peer.sweetheart = true;
        peer.status = peerStatus(peer);
        addStat(p, "charisma", 2.5);
        addStat(p, "looks", 1);
        G.state.addLog(peer.name + " blushes and agrees to walk home with you under the academy maples!", "good", peer.name + " Bond +14, Charisma +2.5");
        if (peer.bond >= 75 && G.people && !p.people.some(n => n.name === peer.name)) {
          const n = G.people.make(p, "friend", { name: peer.name, gender: peer.gender, bond: peer.bond, age: peer.age || p.age, cultivator: peer.cultivator, realm: peer.realm, methods: peer.methods, stats: peer.stats, trait: peer.trait, title: peer.title });
          if (n) n.flags.crush = true;
        }
      } else {
        peer.bond = U.clamp(peer.bond - 4, 0, 100);
        G.state.addLog("You stumble over your compliment, and " + peer.name + " laughs awkwardly.", "dim", "Bond -4");
      }
    } else if (kind === "rumor") {
      peer.bond = U.clamp(peer.bond - 12, 0, 100);
      sc.popularity = U.clamp(sc.popularity + 5, 0, 100);
      addStat(p, "ruthlessness", 3.5);
      addStat(p, "river", 2);
      G.state.addLog("You whisper a juicy scandal about " + peer.name + " across three lunch tables.", "bad", "Popularity +5, Ruthlessness +3.5, Bond -12");
    } else if (kind === "invite_club") {
      if (sc.club) {
        peer.club = sc.club.name.split(" ")[0];
        peer.bond = U.clamp(peer.bond + 8, 0, 100);
        addStat(p, "social", 2);
        G.state.addLog(peer.name + " signs onto the roster of " + sc.club.name + "!", "good", "Bond +8, Social +2");
      } else {
        sc.acts--;
        return false;
      }
    } else if (kind === "bully") {
      const g = U.rand(5, 14);
      p.gold += g;
      peer.bond = U.clamp(peer.bond - 18, 0, 100);
      peer.fearsYou = true;
      peer.status = peerStatus(peer);
      p.flags.schoolBully = p.age;
      addStat(p, "ruthlessness", 5);
      addStat(p, "karma", -3);
      G.state.addLog("You intimidate " + peer.name + " into handing over " + g + " gold.", "bad", "Gold +" + g + ", Ruthlessness +5, Karma -3");
    } else if (kind === "spar") {
      const myP = rawPower(p) + U.rand(-8, 12), foeP = peer.power + U.rand(-8, 12);
      addStat(p, "body", 2); addStat(p, "steel", 2.5); addStat(p, "proficiency", 2);
      if (myP >= foeP) {
        peer.bond = U.clamp(peer.bond + (peer.role === "bully" ? 8 : 4), 0, 100);
        sc.popularity = U.clamp(sc.popularity + 4, 0, 100);
        G.state.addLog("You best " + peer.name + " in a spirited courtyard spar!", "good", "Popularity +4, Body +2, Steel +2.5");
      } else {
        addStat(p, "health", -4 * (G.stats ? G.stats.hpScale(p) : 1));
        G.state.addLog(peer.name + " knocks your wooden blade flying, leaving you bruised and fired up.", "bad", "Body +2, Steel +2.5");
      }
    }
    return true;
  }

  function teacherAct(p, kind) {
    const t = (p.school && p.school.staff || []).find(s => s.role === "teacher");
    return t ? staffAct(p, t.id, kind) : false;
  }

  /* ---------- Yearly & Graduation ---------- */
  function yearly(p) {
    if (!p || !p.alive) return;
    if (p.age === cfg().startAge && !p.school && !p.sect) {
      enroll(p);
      return;
    }
    if (!p.school || p.school.graduated) return;
    const sc = p.school;
    if (p.sect) {
      sc.enrolled = false; sc.graduated = true;
      G.state.addLog("Having joined the " + p.sect + ", you leave " + sc.name + " behind.", "dim");
      return;
    }
    sc.acts = 0;
    (sc.peers || []).forEach(x => { x.age = (x.age || p.age) + 1; });
    (sc.staff || []).forEach(s => { s.age = (s.age || 35) + 1; });
    if (p.age === cfg().highAge && sc.name.includes("Junior")) {
      sc.name = "Qinghe High Academy";
      sc.staff = makeStaff();
      const t = sc.staff.find(x => x.role === "teacher") || sc.staff[0];
      sc.teacher = { name: t.name, rapport: t.rapport, strict: false };
      G.state.addLog("At 13 you advance to Qinghe High Academy (" + sc.staff[0].name + ", " + t.name + ")!", "good");
    }
    if (sc.club) {
      const def = clubDef(sc.club.focus || sc.club.id);
      if (def && def.mods) Object.keys(def.mods).forEach(k => addStat(p, k, def.mods[k] * 0.4));
    }
    if (sc.track === "sect") { addStat(p, "steel", 3); addStat(p, "proficiency", 3); addStat(p, "body", 2); }
    else if (sc.track === "merchant") { p.gold += 18; addStat(p, "social", 2.5); addStat(p, "charisma", 2.5); }
    else if (sc.track === "imperial") { addStat(p, "intelligence", 3.5); addStat(p, "mind", 3); addStat(p, "influence", 3); }

    if (p.age === cfg().trackAge && !sc.track) {
      G.state.addLog("You turn 16! Open the 🏫 School tab to choose your specialization track (Sect Recruiting, Merchant Union, or Imperial Examinations).", "sys");
    }

    if (p.age >= cfg().gradAge && !sc.graduated) {
      sc.enrolled = false;
      sc.graduated = true;
      const g = sc.grade;
      if (g >= 90) {
        p.flags.valedictorian = p.age;
        p.gold += 60;
        addStat(p, "influence", 15);
        addStat(p, "charisma", 10);
        G.state.addLog("You graduate from " + sc.name + " as Valedictorian (Grade " + gradeLetter(g) + ")!", "good", "Gold +60, Influence +15, Charisma +10");
      } else {
        G.state.addLog("You graduate from " + sc.name + " (Grade " + gradeLetter(g) + ").", "event");
      }
      if (sc.track === "imperial") {
        const passP = U.clamp(0.45 + (g - 75) * 0.015 + G.stats.get(p, "intelligence") * 0.002 + G.stats.get(p, "luck") * 0.001, 0.25, 0.96);
        if (U.chance(passP)) {
          p.flags.imperialScholar = p.age;
          p.gold += 180;
          addStat(p, "influence", 35);
          addStat(p, "charisma", 20);
          G.state.addLog("IMPERIAL EXAMINATIONS! Your name is posted in crimson—you pass into the Imperial Court ranks!", "good", "Gold +180, Influence +35, Charisma +20, Yearly Stipend unlocked");
        } else {
          p.gold += 40;
          addStat(p, "intelligence", 6);
          G.state.addLog("You sit the grueling Imperial Examinations and fall just short of the top roll, earning a regional clerkship bonus.", "dim", "Gold +40, Intelligence +6");
        }
      } else if (sc.track === "merchant") {
        p.flags.merchantGuild = p.age;
        p.gold += 160;
        addStat(p, "social", 22);
        addStat(p, "charisma", 22);
        G.state.addLog("MERCHANT UNION CHARTER! You graduate with full Merchant Union seals and caravan credit!", "good", "Gold +160, Social +22, Charisma +22, Yearly Dividend unlocked");
      } else if (sc.track === "sect") {
        p.flags.sectPrepGrad = p.age;
        addStat(p, "proficiency", 20);
        addStat(p, "steel", 18);
        G.state.addLog("SECT PREP GRADUATE! Martial instructors stamp your dossier for the Age-18 Sect Tournament.", "good", "Proficiency +20, Steel +18, Sect Audition Bonus");
      }
      (sc.peers || []).forEach(peer => {
        if (peer.bond >= 65 && G.people && !p.people.some(n => n.name === peer.name)) {
          const n = G.people.make(p, "friend", { name: peer.name, gender: peer.gender, bond: peer.bond, age: peer.age || p.age, cultivator: peer.cultivator, realm: peer.realm, methods: peer.methods, stats: peer.stats, trait: peer.trait, title: peer.title });
          if (n && peer.sweetheart) n.flags.crush = true;
        }
      });
    }
  }

  function yearlyStipend(p) {
    let g = 0;
    if (p.flags && p.flags.imperialScholar !== undefined) g += 45;
    if (p.flags && p.flags.merchantGuild !== undefined) g += 35;
    return g;
  }

  function mod(p, key) {
    if (!isActive(p) || !p.school.club) return 0;
    const def = clubDef(p.school.club.focus || p.school.club.id);
    return def && def.mods && def.mods[key] ? def.mods[key] : 0;
  }

  G.school = {
    isActive, actsLeft, gradeLetter, rawPower, ensure, enroll,
    study, slack, spar, groom, bullyYard,
    joinClub, foundClub, clubActivity, answerQuiz,
    availableTracks, chooseTrack, peerAct, staffAct, teacherAct,
    yearly, yearlyStipend, mod
  };
})();
