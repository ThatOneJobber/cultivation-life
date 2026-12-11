/* Activities: things to do with your spare time (data/activities.json). No DOM access.
   Each is an ordinary set of outcomes with an optional cost, limited to config.perYear a year (p.acts). */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data;
  const A = () => D.activities;

  const budget = p => Math.max(0, A().config.perYear - (p.acts || 0));
  const affairsPerYear = p => 2 + Math.floor(G.sects.rank(p) / 2);
  const affairsLeft = p => Math.max(0, affairsPerYear(p) - (p.affairs || 0));

  // Activities grouped for display, each with whether it can be done now (and why not).
  function groups(p) {
    return A().groups.map(name => ({
      name,
      items: A().activities.filter(a => a.group === name && G.cond.testAll(p, a.if)).map(a => {
        let why = "";
        if (a.gold && p.gold < a.gold) why = "Needs " + a.gold + " gold";
        else if (a.merit && (p.merit || 0) < a.merit) why = "Needs " + a.merit + " merit";
        else if (a.item && G.items.count(p, a.item) < 1) why = "Needs a " + G.items.def(a.item).name;
        else if ((a.group === "Sect" ? affairsLeft(p) : budget(p)) <= 0) why = "No time left this year";
        else if (p.pending) why = "Finish what you are doing first";
        return { a, ok: !why, why };
      })
    })).filter(g => g.items.length);
  }
  const find = id => A().activities.find(a => a.id === id) || null;

  G.activities = { affairsPerYear, affairsLeft, budget, groups, find };
})();
