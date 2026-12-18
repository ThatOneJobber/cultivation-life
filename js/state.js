/* Game state: the current life (`p`), progress that survives death (`meta`),
   the life log, and saving / loading. No DOM access here. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, U = G.util;
  const KEY = "cultivation_life_v1";
  const hasStorage = () => { try { return typeof localStorage !== "undefined" && !!localStorage; } catch (e) { return false; } };

  const S = (G.state = { p: null, meta: { karma: 0, lives: 0, spent: 0, upgrades: {}, achievements: {} } });

  S.addLog = function (text, cls, fx, report, replay) {
    const e = { age: S.p.age, text, cls: cls || "", fx: fx || "" };
    if (report && report.length) e.report = report;
    if (replay) {
      e.replay = replay;
      e.seen = false;
    }
    S.p.log.push(e);
    if (replay) pruneReplays(S.p);
  };

  function pruneReplays(p) {
    if (!p || !Array.isArray(p.log)) return;
    let keep = 5;
    for (let i = p.log.length - 1; i >= 0; i--) {
      if (p.log[i] && p.log[i].replay) {
        if (keep > 0) keep--;
        else delete p.log[i].replay;
      }
    }
  }

  // `heir` (optional): { child, legacy } continues a bloodline. See Game.family.
  S.newLife = function (heir, custom, vow, trial) {
    if (heir) custom = null;
    const meta = S.meta;
    meta.lives++;
    const heavenlyIdx = D.roots.length - 1;
    const heavenlyChance = 0.05 + Math.min(0.15, meta.karma / 1000) + G.karma.heavenlyBonus(meta);
    const karmaCfg = D.balance.karma;
    const chosenVow = G.karma.branchOf(vow) && G.karma.owned(meta, G.karma.vowId(vow)) ? vow : G.karma.defaultVow(meta);
    const chosenTrial = trial && G.karma.trialDef(trial) && G.karma.treeComplete(meta) ? trial : null;
    let root = U.random() < heavenlyChance ? heavenlyIdx : U.rand(0, heavenlyIdx - 1);
    if (heir) root = heir.child.root;
    if (custom && custom.root !== null && custom.root !== undefined) root = custom.root;
    const gifts = heir && heir.child.gifts;
    const ST = G.stats;
    const r1 = ST ? ST.round1 : (x => Math.round(x * 10) / 10);
    const p = (S.p = {
      name: heir ? heir.child.name : (custom && custom.name) || U.pick(D.flavor.names),
      gender: custom && custom.gender ? custom.gender : (U.chance(0.5) ? "male" : "female"),
      age: heir ? Math.max(0, heir.legacy.age - heir.child.born) : 0,
      lifespan: Math.max(60 + U.rand(0, 20) + Math.min(karmaCfg.lifespanCap, Math.floor(meta.karma / karmaCfg.lifespanPerKarma)), heir ? Math.max(0, heir.legacy.age - heir.child.born) + 30 + U.rand(0, 20) : 0),
      realm: 0, highest: 0, qi: 0, root,
      stats: {
        _dwsScaled: true,
        health: 90,
        intelligence: gifts ? gifts.intelligence : r1(30 + U.random() * 40),
        luck: gifts ? r1(gifts.luck + Math.min(karmaCfg.luckCap, Math.floor(meta.karma / karmaCfg.luckPerKarma))) : r1(30 + U.random() * 40 + Math.min(karmaCfg.luckCap, Math.floor(meta.karma / karmaCfg.luckPerKarma))),
        karma: 50,
        looks: gifts && gifts.looks !== undefined ? gifts.looks : r1(28 + U.random() * 46),
        social: r1(30 + U.random() * 40),
        charisma: r1(28 + U.random() * 42),
        ruthlessness: r1(15 + U.random() * 35),
        detachment: r1(10 + U.random() * 25),
        influence: r1(5 + U.random() * 20),
        proficiency: r1(5 + U.random() * 15),
        river: r1(25 + U.random() * 35),
        steel: r1(25 + U.random() * 35),
        body: r1(30 + U.random() * 35),
        mind: r1(30 + U.random() * 35)
      },
      gold: 10, inv: {}, equip: {}, sect: null, sectRank: 0, merit: 0, board: null, partner: null, children: [], generation: heir ? heir.legacy.generation + 1 : 1, flags: {}, log: [],
      meditated: false, pending: null, alive: true,
      deathCause: null, retired: false, eventCount: 0, eventPacing: { hardship: 0, lastFired: {} }, vow: chosenVow, trial: chosenTrial
    });
    p.talents = custom && custom.talent ? [custom.talent] : G.talents.roll(heir);
    if (custom) {
      if (custom.intelligence !== undefined && custom.intelligence !== null) p.stats.intelligence = custom.intelligence;
      if (custom.luck !== undefined && custom.luck !== null) p.stats.luck = custom.luck;
      if (custom.looks !== undefined && custom.looks !== null) p.stats.looks = custom.looks;
    }
    p.paths = []; p.rankV = 22; p.pathsEver = 0; p.ethos = []; p.status = []; p.refine = {}; p.strats = {}; p.stratEquip = []; p.skillOff = []; p.raid = null; p.customPaths = {}; p.estate = { land: 0, disciples: 0 };
    p.gluttony = { power: 0, intelligence: 0, luck: 0, count: 0 }; p.prohibitActive = false; p.tamedBeasts = []; p.tameOffer = null; p.realityTrap = null; p.imperialArmory = { drawn: null }; p.manualQueue = []; p.bodyRestored = false; p.school = null; p.staticNpcs = {};
    if (G.lifestyles) G.lifestyles.ensure(p);
    if (G.soulArts) G.soulArts.ensure(p);
    G.karma.applyStart(p);
    if (ST) {
      p.stats.health = r1(ST.maxHearts(p) * (0.8 + U.random() * 0.15));
      ST.ensure(p);
    }
    const born = heir ? null : rollBackground(p, custom && custom.bg, custom && custom.manual);
    if (heir) { inherit(p, heir); G.people.heirFamily(p, heir); }
    else G.people.birthFamily(p, born && born.bg.id === "cultivator", born && born.art);
    if (G.characters) G.characters.ensure(p);
    G.people.ensure(p);
    if (G.lifestyles) G.lifestyles.migrate(p);
    if (G.chronicle) G.chronicle.ensure(p);
    const r = D.roots[root].name;
    S.addLog((heir ? p.name + ", aged " + p.age + ", takes up the bloodline." : "Born to " + (born ? born.bg.name : "a line of heirs") + ", " + p.name + " opens their eyes.") + " Spiritual root: " + r + (root === heavenlyIdx ? " (a legendary talent!)" : "") + ".", "sys");
    if (born && born.art) S.addLog(born.offered ? (born.bg.secret ? "By luck, a battered cultivation manual came into your family's hands: the " + G.paths.def(born.art).name + ". Decide whether to study it or save your slot." : "Your clan offers to teach you the " + G.paths.def(born.art).name + ". Decide whether to accept it or save your slot.") : "You begin life with the " + G.paths.def(born.art).name + ".", "sys");
    else if (born) S.addLog("Nobody around you knows anything about cultivation. Without a manual, your qi will not stir.", "sys");
    if (heir) S.addLog("You are the child of " + heir.legacy.parent + ", generation " + p.generation + " of your bloodline." + (p.inheritance ? " " + p.inheritance : ""), "sys");
    p.talents.forEach(id => { const t = G.talents.def(id); S.addLog("Talent: " + t.name + " (" + G.talents.RARITY[t.rarity] + "). " + t.desc, "sys"); });
    if (meta.karma > 0) S.addLog("Karma from past lives gently shapes your fate.", "sys");
    G.paths.nextOffer(p);
    S.save();
    return p;
  };

  // Most mortals are born with no cultivation manual at all (see balance.json techniques.birth).
  function rollBackground(p, forced, chosen) {
    const bgs = D.paths.config.birth.backgrounds;
    let r = U.random(), bg = bgs[bgs.length - 1];
    for (const b of bgs) { r -= b.share; if (r <= 0) { bg = b; break; } }
    if (forced) bg = bgs.find(b => b.id === forced) || bg;
    p.background = bg.id;
    if (bg.gold) p.gold += U.rand(bg.gold[0], bg.gold[1]);
    if (bg.intelligence) p.stats.intelligence = G.stats.clampStat(p, "intelligence", p.stats.intelligence + bg.intelligence);
    if (bg.id === "noble" || bg.id === "cultivator" || bg.id === "sect_family") {
      p.stats.influence = G.stats.clampStat(p, "influence", p.stats.influence + 28);
      p.stats.looks = G.stats.clampStat(p, "looks", p.stats.looks + 10);
    } else if (bg.id === "merchant") {
      p.stats.social = G.stats.clampStat(p, "social", p.stats.social + 15);
      p.stats.charisma = G.stats.clampStat(p, "charisma", p.stats.charisma + 12);
    }
    let art = null, offered = false;
    if (chosen !== undefined && chosen !== null) {
      // the player chose: one offered manual, or nothing at all
      if (chosen !== "none" && G.paths.def(chosen)) { art = chosen; p.bornArt = true; G.paths.learn(p, art); }
    } else if (U.random() < bg.chance + (S.forceManual || 0)) {
      art = G.paths.randomPath(p, { grade: [1, bg.maxGrade], method: true });
      if (art) {
        offered = true;
        G.paths.queueOffer(p, art, bg.secret ? "Your family secretly found a tattered cultivation manual (" + G.paths.def(art).name + "). Accept it or keep your slot free?" : "Your clan offers to teach you its heirloom manual (" + G.paths.def(art).name + "). Accept it or keep your slot free?", { secret: !!bg.secret, born: true });
      }
    }
    return { bg, art, offered };
  }

  // What a child gets from the parent: talent for the mind and luck, some gold, and the parent's best art.
  function inherit(p, heir) {
    const h = D.balance.family.heir, t = heir.child.talent, bits = [];
    const gold = Math.min(h.goldCap, Math.floor(heir.legacy.gold * h.goldShare));
    p.gold += gold;
    if (!heir.child.gifts) {
      p.stats.intelligence = G.stats.clampStat(p, "intelligence", p.stats.intelligence + Math.round(t * h.intelligencePerTalent));
      p.stats.luck = G.stats.clampStat(p, "luck", p.stats.luck + Math.round(t * h.luckPerTalent));
      p.stats.looks = G.stats.clampStat(p, "looks", p.stats.looks + Math.round(t * 0.12));
    }
    if (heir.child.note) bits.push("a nature that is " + heir.child.note);
    if (gold) bits.push(gold + " gold");
    if (heir.legacy.path && G.paths.def(heir.legacy.path) && U.chance(0.5) && G.paths.queueOffer(p, heir.legacy.path, "Your parent's bloodline offers you their great manual: " + G.paths.def(heir.legacy.path).name + ".")) bits.push("an offer of the cultivation manual " + G.paths.def(heir.legacy.path).name);
    if (heir.legacy.method && G.paths.def(heir.legacy.method) && G.paths.queueOffer(p, heir.legacy.method, "Your parent's legacy offers you their manual: " + G.paths.def(heir.legacy.method).name + ".")) bits.push("an offer of the manual " + G.paths.def(heir.legacy.method).name);
    if (heir.legacy.item && G.items.def(heir.legacy.item)) { G.items.add(p, heir.legacy.item, 1); G.items.def(heir.legacy.item).type === "equipment" && (p.equip[G.items.def(heir.legacy.item).slot] = heir.legacy.item); bits.push("the heirloom " + G.items.def(heir.legacy.item).name); }
    p.inheritance = bits.length ? "You inherit " + bits.join(" and ") + "." : "";
  }

  // v0.21: arts became methods (lesser cultivation paths). Old arts carry over as methods, with their practice.
  function migrateArts(p) {
    G.paths.ensure(p);
    if (p.customArts) { Object.keys(p.customArts).forEach(id => { const d = p.customArts[id]; d.kind = "common"; p.customPaths[id] = d; }); delete p.customArts; G.paths.registerCustom(p); }
    if (p.tech) {
      Object.keys(p.tech).forEach(id => {
        const d = G.paths.def(id);
        if (!d || G.paths.has(p, id)) return;
        p.paths.push({ id, origin: id, years: p.tech[id] || 0, tier: 1, picks: [], pending: [] });
        if (d.kind === "method") p.pathsEver = Math.max(p.pathsEver || 0, G.paths.realCount(p));
      });
      delete p.tech; delete p.techEquip; delete p.everArt;
    }
    G.paths.migrate(p);
    if (p.people) p.people.forEach(n => { if (n.arts && !n.methods) { n.methods = n.arts.filter(id => G.paths.def(id)); } delete n.arts; if (!n.methods) n.methods = []; });
    if (p.children) p.children.forEach(c => { delete c.art; });
  }

  S.save = function () {
    if (S.p && G.achievements) G.achievements.check(S.p);
    if (!hasStorage()) return;
    try { localStorage.setItem(KEY, JSON.stringify({ p: S.p, meta: S.meta })); } catch (e) { /* storage full or blocked */ }
  };

  S.load = function () {
    if (!hasStorage()) return false;
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!isValidSave(d)) return false;
      const m = G.achievements.fixMeta(G.karma.fixMeta(d.meta));
      normalize(d.p, m);
      S.p = d.p; S.meta = m;
      return true;
    } catch (e) { return false; }
  };

  // Brings saves from older versions up to date (and drops items that no longer exist).
  function normalize(p, saveMeta) {
    if (!p.eventPacing || typeof p.eventPacing !== "object" || Array.isArray(p.eventPacing)) p.eventPacing = { hardship: 0, lastFired: {} };
    if (!Number.isFinite(p.eventPacing.hardship)) p.eventPacing.hardship = 0;
    p.eventPacing.hardship = U.clamp(p.eventPacing.hardship, 0, D.balance.eventPacing.maxHardship);
    if (!p.eventPacing.lastFired || typeof p.eventPacing.lastFired !== "object" || Array.isArray(p.eventPacing.lastFired)) p.eventPacing.lastFired = {};
    Object.keys(p.eventPacing.lastFired).forEach(id => {
      if (!D.events.some(e => e.id === id) || !Number.isFinite(p.eventPacing.lastFired[id])) delete p.eventPacing.lastFired[id];
    });
    if (!p.inv) {
      p.inv = {};
      if (p.pills) p.inv.breakthrough_pill = p.pills; // v0.2 saves had a plain pill counter
    }
    delete p.pills;
    if (!p.equip) p.equip = {};
    Object.keys(p.inv).forEach(id => { if (!G.items.def(id) || !(p.inv[id] > 0)) delete p.inv[id]; });
    G.items.SLOTS.forEach(s => { if (p.equip[s] && !p.inv[p.equip[s]]) p.equip[s] = null; });
    migrateArts(p);
    if (p.pending === "__battle__" && !p.battle) p.pending = null; // a save from mid-battle with no battle data
    if (!G.sects.def(p.sect)) p.sect = null; // v0.4 saves: sects had no ranks, so members start at the bottom
    if (!p.sect || !(p.sectRank >= 0)) p.sectRank = 0;
    if (p.sect) p.sectRank = Math.min(p.sectRank, G.sects.def(p.sect).ranks.length - 1);
    if (!p.sect || !(p.merit >= 0)) p.merit = 0;
    p.board = null;
    if (!p.children) p.children = []; // v0.5 saves had no family
    if (p.partner && typeof p.partner.bond !== "number") p.partner = null;
    if (!p.partner) p.partner = null;
    if (!(p.generation >= 1)) p.generation = 1;
    if (!Array.isArray(p.people)) { // v0.12 and older: no people yet. Give the character the parents they would have had.
      p.people = []; p.nextNpc = 1; p.social = 0;
      ["father", "mother"].forEach(rel => { const n = G.people.make(p, rel, { age: p.age + U.rand(20, 32), bond: U.rand(40, 65) }); if (n.age >= n.lifespan) p.people.pop(); });
    }
    if (!(p.acts >= 0)) p.acts = 0;
    if (!Array.isArray(p.talents)) p.talents = [];
    G.quests.ensure(p);
    G.paths.ensure(p);
    G.status.ensure(p);
    G.strategies.ensure(p);
    if (!p.refine) p.refine = {};
    G.items.SLOTS.forEach(sl => { if (p.equip[sl] === undefined) p.equip[sl] = null; });
    if (p.pending === "__raid__" && !p.raid) p.pending = null;
    if (p.raid && !G.raids.def(p.raid.id)) { p.raid = null; if (p.pending === "__raid__") p.pending = null; }
    if (p.negotiate === undefined) p.negotiate = null;
    if (!p.sect) p.negotiate = null;
    if (!p.estate) p.estate = { land: 0, disciples: 0 };
    G.paths.registerCustom(p);
    if (p.contract === undefined) p.contract = null;
    G.karma.migrateLife(p, saveMeta || S.meta);
    if (p.pending === "__offers__" && !(p.offers && p.offers.length)) p.pending = null;
    if (p.pending === "__manuals__" && !(p.manualOffer && p.manualOffer.length)) p.pending = null;
    if (p.pending === "__tame__" && !p.tameOffer) p.pending = null;
    if (p.prohibitActive === undefined) p.prohibitActive = false;
    if (p.realityTrap === undefined) p.realityTrap = null;
    if (p.tameOffer === undefined) p.tameOffer = null;
    if (!Array.isArray(p.manualQueue)) p.manualQueue = [];
    if (p.bodyRestored === undefined) p.bodyRestored = false;
    if (G.soulArts) {
      G.soulArts.ensure(p);
      if (p.pending === "__snatch__" && !p.snatchOffer) p.pending = null;
      if (p.pending === "__hosted__" && !p.soul.host) p.pending = null;
    }
    if (G.school) G.school.ensure(p);
    if (G.chronicle) G.chronicle.ensure(p, saveMeta || S.meta);
    if (G.characters) G.characters.ensure(p);
    G.stats.ensure(p);
    if (G.characters) G.characters.ensure(p);
    G.people.ensure(p);
    if (G.lifestyles) G.lifestyles.migrate(p);
    if (p.sect && !p.people.some(n => n.rel === "member")) G.people.sectRoster(p);
    if (Array.isArray(p.log)) {
      p.log.forEach(e => { if (e && e.replay) e.seen = true; });
      pruneReplays(p);
    }
  }

  function isValidSave(d) {
    return !!(d && d.p && d.meta && d.p.stats && typeof d.p.age === "number" &&
      typeof d.p.realm === "number" && Array.isArray(d.p.log) && D.realms[d.p.realm] && D.roots[d.p.root]);
  }

  // A save as text the player can keep in a file.
  S.exportSave = () => JSON.stringify({ game: "cultivation-life", version: 1, p: S.p, meta: S.meta }, null, 2);

  // Returns null on success, or an error message.
  S.importSave = function (text) {
    let d;
    try { d = JSON.parse(text); } catch (e) { return "That file is not valid JSON."; }
    if (!isValidSave(d)) return "That file does not look like a Cultivation Life save.";
    const m = G.achievements.fixMeta(G.karma.fixMeta(d.meta));
    normalize(d.p, m);
    S.p = d.p; S.meta = m;
    S.save();
    return null;
  };

  S.reset = function () {
    if (hasStorage()) { try { localStorage.removeItem(KEY); } catch (e) {} }
    S.meta = { karma: 0, lives: 0, spent: 0, upgrades: {}, achievements: {} };
    S.newLife();
  };
})();
