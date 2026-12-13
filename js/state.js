/* Game state: the current life (`p`), progress that survives death (`meta`),
   the life log, and saving / loading. No DOM access here. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, U = G.util;
  const KEY = "cultivation_life_v1";
  const hasStorage = () => { try { return typeof localStorage !== "undefined" && !!localStorage; } catch (e) { return false; } };

  const S = (G.state = { p: null, meta: { karma: 0, lives: 0, spent: 0, upgrades: {}, achievements: {} } });

  S.addLog = function (text, cls, fx, report) {
    const e = { age: S.p.age, text, cls: cls || "", fx: fx || "" };
    if (report && report.length) e.report = report;
    S.p.log.push(e);
  };

  // `heir` (optional): { child, legacy } continues a bloodline. See Game.family.
  S.newLife = function (heir, custom) {
    if (heir) custom = null;
    const meta = S.meta;
    meta.lives++;
    const heavenlyIdx = D.roots.length - 1;
    const heavenlyChance = 0.05 + Math.min(0.15, meta.karma / 1000) + G.karma.heavenlyBonus(meta);
    let root = U.random() < heavenlyChance ? heavenlyIdx : U.rand(0, heavenlyIdx - 1);
    if (heir) root = heir.child.root;
    if (custom && custom.root !== null && custom.root !== undefined) root = custom.root;
    const gifts = heir && heir.child.gifts;
    const p = (S.p = {
      name: heir ? heir.child.name : (custom && custom.name) || U.pick(D.flavor.names),
      gender: custom && custom.gender ? custom.gender : (U.chance(0.5) ? "male" : "female"),
      age: heir ? Math.max(0, heir.legacy.age - heir.child.born) : 0,
      lifespan: Math.max(60 + U.rand(0, 20) + Math.min(20, Math.floor(meta.karma / 20)), heir ? Math.max(0, heir.legacy.age - heir.child.born) + 30 + U.rand(0, 20) : 0),
      realm: 0, highest: 0, qi: 0, root,
      stats: {
        health: 80 + U.rand(0, 15),
        intelligence: gifts ? gifts.intelligence : 30 + U.rand(0, 40),
        luck: gifts ? U.clamp(gifts.luck + Math.min(10, Math.floor(meta.karma / 30)), 0, 100) : U.clamp(30 + U.rand(0, 40) + Math.min(20, Math.floor(meta.karma / 15)), 0, 100),
        karma: 50
      },
      gold: 10, inv: {}, equip: {}, sect: null, sectRank: 0, merit: 0, board: null, partner: null, children: [], generation: heir ? heir.legacy.generation + 1 : 1, flags: {}, log: [],
      meditated: false, pending: null, alive: true,
      deathCause: null, retired: false, eventCount: 0
    });
    p.talents = custom && custom.talent ? [custom.talent] : G.talents.roll(heir);
    if (custom) { if (custom.intelligence) p.stats.intelligence = custom.intelligence; if (custom.luck) p.stats.luck = custom.luck; }
    p.paths = []; p.rankV = 22; p.pathsEver = 0; p.ethos = []; p.status = []; p.refine = {}; p.strats = {}; p.stratEquip = []; p.skillOff = []; p.raid = null; p.customPaths = {}; p.estate = { land: 0, disciples: 0 };
    G.karma.applyStart(p);
    const born = heir ? null : rollBackground(p, custom && custom.bg, custom && custom.manual);
    if (heir) { inherit(p, heir); G.people.heirFamily(p, heir); }
    else G.people.birthFamily(p, born && born.bg.id === "cultivator", born && born.art);
    G.people.ensure(p);
    const r = D.roots[root].name;
    S.addLog((heir ? p.name + ", aged " + p.age + ", takes up the bloodline." : "Born to " + (born ? born.bg.name : "a line of heirs") + ", " + p.name + " opens their eyes.") + " Spiritual root: " + r + (root === heavenlyIdx ? " (a legendary talent!)" : "") + ".", "sys");
    if (born && born.art) S.addLog(born.bg.secret ? "By luck, a battered cultivation manual came into your family's hands: the " + G.paths.def(born.art).name + ". Keep it secret. Those who covet manuals kill for them." : "Your clan has taught you the " + G.paths.def(born.art).name + " since you could walk.", "sys");
    else if (born) S.addLog("Nobody around you knows anything about cultivation. Without a manual, your qi will not stir.", "sys");
    if (heir) S.addLog("You are the child of " + heir.legacy.parent + ", generation " + p.generation + " of your bloodline." + (p.inheritance ? " " + p.inheritance : ""), "sys");
    p.talents.forEach(id => { const t = G.talents.def(id); S.addLog("Talent: " + t.name + " (" + G.talents.RARITY[t.rarity] + "). " + t.desc, "sys"); });
    if (meta.karma > 0) S.addLog("Karma from past lives gently shapes your fate.", "sys");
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
    if (bg.intelligence) p.stats.intelligence = U.clamp(p.stats.intelligence + bg.intelligence, 0, 100);
    let art = null;
    if (chosen !== undefined && chosen !== null) {
      // the player chose: one offered manual, or nothing at all
      if (chosen !== "none" && G.paths.def(chosen)) { art = chosen; p.bornArt = true; G.paths.learn(p, art); }
    } else if (U.random() < bg.chance + (S.forceManual || 0)) {
      art = G.paths.randomPath(p, { grade: [1, bg.maxGrade], method: true });
      if (art) { p.bornArt = true; G.paths.learn(p, art); if (bg.secret) p.flags.secret = 0; }
    }
    return { bg, art };
  }

  // What a child gets from the parent: talent for the mind and luck, some gold, and the parent's best art.
  function inherit(p, heir) {
    const h = D.balance.family.heir, t = heir.child.talent, bits = [];
    const gold = Math.min(h.goldCap, Math.floor(heir.legacy.gold * h.goldShare));
    p.gold += gold;
    if (!heir.child.gifts) { p.stats.intelligence = U.clamp(p.stats.intelligence + Math.round(t * h.intelligencePerTalent), 0, 100); p.stats.luck = U.clamp(p.stats.luck + Math.round(t * h.luckPerTalent), 0, 100); }
    if (heir.child.note) bits.push("a nature that is " + heir.child.note);
    if (gold) bits.push(gold + " gold");
    if (heir.legacy.path && G.paths.def(heir.legacy.path) && U.chance(0.5) && G.paths.learn(p, heir.legacy.path)) bits.push("the cultivation manual " + G.paths.def(heir.legacy.path).name);
    if (heir.legacy.method && G.paths.def(heir.legacy.method) && G.paths.learn(p, heir.legacy.method)) bits.push("the manual " + G.paths.def(heir.legacy.method).name);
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
      normalize(d.p);
      S.p = d.p; S.meta = G.achievements.fixMeta(G.karma.fixMeta(d.meta));
      return true;
    } catch (e) { return false; }
  };

  // Brings saves from older versions up to date (and drops items that no longer exist).
  function normalize(p) {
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
    if (p.pending === "__offers__" && !(p.offers && p.offers.length)) p.pending = null;
    if (p.pending === "__manuals__" && !(p.manualOffer && p.manualOffer.length)) p.pending = null;
    G.people.ensure(p);
    if (p.sect && !p.people.some(n => n.rel === "member")) G.people.sectRoster(p);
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
    normalize(d.p);
    S.p = d.p; S.meta = G.achievements.fixMeta(G.karma.fixMeta(d.meta));
    S.save();
    return null;
  };

  S.reset = function () {
    if (hasStorage()) { try { localStorage.removeItem(KEY); } catch (e) {} }
    S.meta = { karma: 0, lives: 0, spent: 0, upgrades: {}, achievements: {} };
    S.newLife();
  };
})();
