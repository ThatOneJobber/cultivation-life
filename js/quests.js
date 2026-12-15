/* The System: quests that appear as you live (data/quests.json). No DOM access.
   p.quests       [{ id, start, deadline, base: {name: value at the time of acceptance} }]
   p.questsDone   ids of completed quests
   A quest is offered when its "if" conditions hold, and completed when all its "goal"
   conditions hold and every "delta" counter has risen by the required amount. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, U = G.util;
  const all = () => D.quests.quests;
  const def = id => all().find(q => q.id === id) || null;

  const enabled = () => !(G.settings && G.settings.get("system") === false);
  const ensure = p => { if (!Array.isArray(p.quests)) p.quests = []; if (!Array.isArray(p.questsDone)) p.questsDone = []; };

  function offerable(p) {
    ensure(p);
    return all().filter(q => !p.quests.some(a => a.id === q.id) && !p.questsDone.includes(q.id) && G.cond.testAll(p, q.if) && !(q.goal && q.goal.length && G.cond.testAll(p, q.goal) && !q.delta));
  }

  function accept(p, q) {
    const base = {};
    Object.keys(q.delta || {}).forEach(k => { base[k] = G.cond.value(p, k); });
    p.quests.push({ id: q.id, start: p.age, deadline: p.age + q.years, base });
  }

  // Offers one new quest now and then, if there is room.
  function offer(p) {
    ensure(p);
    const c = D.quests.config;
    if (!enabled() || p.quests.length >= c.maxActive || !U.chance(c.offerChance)) return null;
    const pool = offerable(p);
    if (!pool.length) return null;
    let r = U.random() * pool.reduce((s, q) => s + q.weight, 0), pick = pool[pool.length - 1];
    for (const q of pool) { r -= q.weight; if (r <= 0) { pick = q; break; } }
    accept(p, pick);
    return pick;
  }

  // Plain-language text for a goal condition such as "paths>=2".
  const NAMES = { paths: "Follow {n} manual(s) or path(s)", friends: "Have {n} friend(s)", mentors: "Have a mentor", pets: "Have a pet", children: "Have {n} child(ren)", gold: "Hold {n} gold", intelligence: "Intelligence {n}", luck: "Luck {n}", karma: "Karma {n}", health: "Health {n}%", hearts: "Hearts {n}", looks: "Looks {n}", social: "Social {n}", charisma: "Charisma {n}", ruthlessness: "Ruthlessness {n}", wealth: "Wealth {n}", influence: "Influence {n}", proficiency: "Proficiency {n}", river: "River {n}", steel: "Steel {n}", body: "Body Endurance {n}", mind: "Mind Endurance {n}", constitution: "Constitution {n}", lifespan: "Lifespan {n}", age: "Reach age {n}", masters: "Master a manual or path", rank: "Reach sect rank {n}", wins: "Win {n} battles" };
  function describe(expr) {
    const e = G.cond.parse(expr);
    if (!e) return expr;
    if (e.name === "sect" && !e.neg) return "Join a sect";
    if (e.name === "partner" && !e.neg) return "Find a partner";
    if (e.name === "realm") return "Reach the " + D.realms[Math.min(e.num, D.realms.length - 1)].name + " realm";
    if (e.name === "qiRatio") return "Fill your qi bar";
    const t = NAMES[e.name];
    return t ? t.replace("{n}", e.num).replace("(s)", e.num === 1 ? "" : "s").replace("(ren)", e.num === 1 ? "" : "ren") : expr;
  }

  // How far along a quest is: [{ label, done }]
  function progress(p, a) {
    const q = def(a.id), rows = [];
    Object.keys(q.delta || {}).forEach(k => { const have = Math.max(0, G.cond.value(p, k) - a.base[k]); rows.push({ label: ({ wins: "Battles won", merit: "Merit earned" }[k] || k) + " " + Math.min(have, q.delta[k]) + "/" + q.delta[k], done: have >= q.delta[k] }); });
    (q.goal || []).forEach(g => rows.push({ label: describe(g), done: G.cond.test(p, g) }));
    return rows;
  }
  const complete = (p, a) => progress(p, a).every(r => r.done);

  G.quests = { enabled, all, def, ensure, offer, offerable, progress, complete };
})();
