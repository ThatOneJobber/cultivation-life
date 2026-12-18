/* The karma tree: permanent upgrades bought with the karma you earn when you die.
   Definitions live in data/karma.json. No DOM access.

   meta.karma     total karma ever earned (also gives a small passive bonus at birth)
   meta.spent     karma spent on upgrades
   meta.upgrades  { nodeId: true } what you own

   Vows are permanent unlocks and are selected at birth for one life. Their benefits
   are full in-band and quarter strength out-of-band; their prices apply for the life.
*/
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;
  const K = () => G.data.karma;
  const meta = () => G.state.meta;

  let cache = null;
  function map() {
    if (!cache || cache.src !== K()) { cache = { src: K(), map: {} }; K().nodes.forEach(n => (cache.map[n.id] = n)); }
    return cache.map;
  }
  const def = id => map()[id] || null;
  const nodes = () => K().nodes;
  const owned = (m, id) => !!(m.upgrades && m.upgrades[id]);
  const ownedNodes = m => nodes().filter(n => owned(m, n.id));
  const available = m => Math.max(0, (m.karma || 0) - (m.spent || 0) - (m.sunk || 0));
  const vowId = branch => ({ good: "g_vow", evil: "e_vow", neutral: "n_vow" }[branch] || null);
  const branchOf = id => ({ good: "good", evil: "evil", neutral: "neutral", g_vow: "good", e_vow: "evil", n_vow: "neutral" }[id] || null);
  const vows = m => ["good", "evil", "neutral"].filter(b => owned(m, vowId(b)));
  const defaultVow = m => vows(m)[0] || null;
  const trialDefs = () => K().trials || [];
  const trialDef = id => trialDefs().find(t => t.id === id) || null;
  const treeComplete = m => nodes().every(n => owned(m, n.id));

  // "good", "evil" or "neutral" for the karma stat of this life.
  function band(p) {
    const k = p.stats.karma, b = K().bands;
    return k >= b.good ? "good" : k <= b.evil ? "evil" : "neutral";
  }

  // Why a node cannot be bought right now, or null if it can.
  function blocked(m, id) {
    const n = def(id);
    if (!n) return "unknown";
    if (owned(m, id)) return "owned";
    for (const r of n.requires || []) if (!owned(m, r)) return "Needs " + def(r).name;
    if (available(m) < n.cost) return "Needs " + (n.cost - available(m)) + " more karma";
    return null;
  }

  function buy(id) {
    const m = meta();
    if (blocked(m, id)) return false;
    m.upgrades[id] = true;
    m.spent += def(id).cost;
    return true;
  }

  // Reset permanent purchases, retaining the configured share of their cost.
  function respec() {
    const m = meta();
    m.upgrades = {};
    m.spent = Math.round(m.spent * K().respecKeep);
  }

  function trialBlocked(m, id) {
    const t = trialDef(id);
    if (!t) return "unknown";
    if (!treeComplete(m)) return "Unlock every permanent node first";
    if (available(m) < t.cost) return "Needs " + (t.cost - available(m)) + " more karma";
    return null;
  }
  function acceptTrial(id) {
    const m = meta(), why = trialBlocked(m, id), t = trialDef(id);
    if (why || !t) return null;
    m.sunk = (m.sunk || 0) + t.cost;
    return id;
  }

  function payout(highest, age, lifeKarma, retired) {
    const c = G.data.balance.karma.payout;
    const alignment = Math.min(c.alignmentCap, Math.abs((lifeKarma || 50) - 50) / c.alignmentDivisor);
    return Math.round((highest || 0) * c.realm + (age || 0) / c.ageDivisor + alignment + (retired ? c.retireBonus : 0));
  }

  function vowFor(p, m) {
    const branch = branchOf(p && p.vow);
    return branch && owned(m, vowId(branch)) ? branch : null;
  }
  function branchStrength(p, n, m) {
    const vow = vowFor(p, m);
    if (n.branch === "trunk" || n.branch !== vow) return 0;
    return band(p) === vow ? 1 : 0.25;
  }

  // Bonus for a key (see items.js MOD_KEYS) from owned upgrades.
  function mod(p, key) {
    const m = meta();
    if (!m || !m.upgrades || !K()) return 0;
    let sum = 0;
    const vow = vowFor(p, m);
    for (const n of ownedNodes(m)) {
      const active = n.branch === "trunk" || n.branch === vow;
      if (active && n.always && n.always[key]) sum += n.always[key];
      if (n.mods && n.mods[key]) {
        const strength = n.branch === "trunk" ? 1 : branchStrength(p, n, m);
        sum += n.mods[key] * strength;
      }
    }
    const t = trialDef(p && p.trial);
    if (t && t.mods && t.mods[key]) sum += t.mods[key];
    return sum;
  }

  // Scales a change to the karma stat by upgrades such as "Dominion" (halves good karma gained).
  function flow(delta) {
    const m = meta();
    let mult = 1;
    const p = G.state.p;
    for (const n of ownedNodes(m)) if (n.flow) {
      const strength = branchStrength(p, n, m);
      if (!strength) continue;
      const raw = delta > 0 ? n.flow.gain : n.flow.loss;
      if (raw !== undefined) mult *= 1 + (raw - 1) * strength;
    }
    const x = Math.abs(delta) * mult;
    const whole = Math.floor(x);
    return Math.sign(delta) * (whole + (U.random() < x - whole ? 1 : 0)); // 0.5 becomes 0 or 1 at random, so small changes still happen
  }

  const heavenlyBonus = m => ownedNodes(m).filter(n => n.branch === "trunk").reduce((s, n) => s + (n.start && n.start.heavenly || 0), 0);

  // Applied to a brand new life.
  function applyStart(p) {
    const m = meta(), vow = vowFor(p, m);
    for (const n of ownedNodes(m)) {
      if (n.branch !== "trunk" && n.branch !== vow) continue;
      const s = n.start;
      if (!s) continue;
      if (s.gold) p.gold += s.gold;
      if (s.intelligence) p.stats.intelligence = G.stats.clampStat(p, "intelligence", p.stats.intelligence + s.intelligence);
      if (s.luck) p.stats.luck = G.stats.clampStat(p, "luck", p.stats.luck + s.luck);
      if (s.looks) p.stats.looks = G.stats.clampStat(p, "looks", p.stats.looks + s.looks);
      if (s.body) p.stats.body = G.stats.clampStat(p, "body", p.stats.body + s.body);
      if (s.mind) p.stats.mind = G.stats.clampStat(p, "mind", p.stats.mind + s.mind);
      if (s.health) p.stats.health = G.stats.clampStat(p, "health", p.stats.health + s.health);
      if (s.lifespan) p.lifespan += s.lifespan;
      if (s.karma !== undefined) p.stats.karma = s.karma;
    }
  }

  // Clean up the meta object from old or imported saves.
  function fixMeta(m) {
    if (!(m.karma >= 0)) m.karma = 0;
    if (!(m.lives >= 0)) m.lives = 0;
    const up = {};
    if (m.upgrades && typeof m.upgrades === "object") Object.keys(m.upgrades).forEach(id => { if (def(id) && m.upgrades[id]) up[id] = true; });
    m.upgrades = up;
    m.spent = Number.isFinite(m.spent) && m.spent >= 0 ? m.spent : 0;
    m.sunk = Number.isFinite(m.sunk) && m.sunk >= 0 ? m.sunk : 0;
    return m;
  }

  function migrateLife(p, m) {
    if (!p || typeof p !== "object") return p;
    if (!branchOf(p.vow) || !owned(m, vowId(p.vow))) p.vow = defaultVow(m);
    if (p.trial && !trialDef(p.trial)) p.trial = null;
    return p;
  }

  G.karma = { def, nodes, owned, ownedNodes, available, band, blocked, buy, respec, mod, flow, heavenlyBonus, applyStart, fixMeta,
    vowId, branchOf, vows, defaultVow, migrateLife, trialDefs, trialDef, treeComplete, trialBlocked, acceptTrial, payout };
})();
