/* Condition mini-language used by the JSON data files ("if": [...]).
   Every entry in an "if" list must be true.

   Examples:
     "luck>=25"              stat / number comparison
     "gold>=10"
     "ageRatio>0.7"          age divided by lifespan
     "flag:hasRival"         a story flag has been set
     "!flag:rivalDone"       ...or has not
     "since:master>=5"       years since that flag was set
     "sect"  /  "!sect"      is in any sect / is not
     "sect:Azure Cloud Sect" is in that specific sect
     "partner"               has a partner (also partner:mortal, partner:cultivator)
     "bond>=50", "children<3", "partnerAge", "generation"  family numbers
     "rank>=2"               sect rank (0 = lowest; 0 also when in no sect)
     "merit>=100"            merit earned with the sect
     "root:Fire"             spiritual root is Fire
     "cause:old age"         the life ended with a cause of death containing this text
     "highest>=6", "lives>=5", "totalKarma>=500", "paths>=3", "masters>=1" (paths at Master stage), "retired", "alive"  (used by achievements)
     "item:antidote"         you own at least one Antidote
     "item:healing_pill>=3"  you own three or more Healing Pills
     "path:vampirism"        you follow (or evolved from) this cultivation path; "pathTier>=3", "paths>=2"
     "ethos:ruthless"        your paths gave you this personality (see data/paths.json)
     "talent:blood_affinity" you were born with that talent (see data/talents.json)
     People (see data/people.json). In an event with a "with" clause, or a social action, these describe the person it is about:
     "npc:cultivator", "npc:male", "npc:female", "npc:old", "npc:young", "npc:proud" (a trait)
     "npcBond>=50", "npcAge>=60", "npcRealm>=2", "npcLevel<10", "npcMethods<3", "npcTalent>=40"
     "rankGap>=1" (a sect member who outranks you by at least one rank), "npcRank>=3"
     "friends>=2", "rivals>=1", "pets>=1", "siblings>=1", "mentors>=1", "parentsAlive>=1", "npcs>=3"   counts of living people
   Stat names (health, luck, ...) include equipment bonuses. "power" is the total
   fighting bonus from equipment.
*/
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;

  const STAT_NAMES = ["health", "intelligence", "luck", "karma", "looks", "social", "charisma", "ruthlessness", "detachment", "influence", "proficiency", "river", "steel", "body", "mind"];
  const DERIVED_STATS = ["hearts", "maxHearts", "wealth", "constitution", "manual1", "manual2", "manual3", "extraManuals", "powerRating"];
  const NUM_NAMES = STAT_NAMES.concat(DERIVED_STATS, ["gold", "qi", "power", "age", "realm", "lifespan", "ageRatio", "qiRatio", "rank", "merit", "bond", "children", "partnerAge", "generation", "highest", "lives", "totalKarma", "arts", "masters", "retired", "alive", "wins", "paths", "pathTier", "lifestyleTier", "land", "disciples",
    "schoolGrade", "schoolPop",
    "friends", "rivals", "pets", "siblings", "mentors", "parentsAlive", "npcs", "npcAge", "npcBond", "npcRealm", "npcLevel", "npcMethods", "npcTalent", "npcRank", "rankGap"]);
  const RE = /^(!?)([A-Za-z]+)(?::([A-Za-z0-9_ ]+?))?\s*(?:(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?))?$/;

  const NPC_ARGS = ["cultivator", "male", "female", "old", "young", "backer"];
  let npcTraits = [];
  let talentIds = [];
  const setTalents = t => { talentIds = t; };
  let pathIds = [], ethosIds = [], lifestyleIds = [];
  const setPaths = (paths, ethos) => { pathIds = paths; ethosIds = ethos; };
  const setLifestyles = l => { lifestyleIds = l; };
  const setTraits = t => { npcTraits = t; };

  function parse(expr) {
    const m = RE.exec(String(expr).trim());
    if (!m) return null;
    return { neg: m[1] === "!", name: m[2], arg: m[3], op: m[4], num: m[5] === undefined ? undefined : parseFloat(m[5]) };
  }

  function compare(a, op, b) {
    switch (op) {
      case ">=": return a >= b;
      case "<=": return a <= b;
      case ">": return a > b;
      case "<": return a < b;
      case "==": return a === b;
      case "!=": return a !== b;
    }
    return !!a;
  }

  // Numeric value of a named quantity for the current player (continuous numeric DWS scale).
  function value(p, name) {
    if (STAT_NAMES.includes(name) || DERIVED_STATS.includes(name)) {
      if (G.stats && G.stats.get) return G.stats.get(p, name);
      return p.stats[name] || 0;
    }
    switch (name) {
      case "power": return G.items.mod(p, "power");
      case "gold": case "qi": case "age": case "realm": case "lifespan": return p[name];
      case "rank": return G.sects.rank(p);
      case "merit": return p.sect ? p.merit || 0 : 0;
      case "bond": return G.family.bond(p);
      case "children": return p.children.length;
      case "partnerAge": return p.partner ? p.partner.age : 0;
      case "generation": return p.generation || 1;
      case "highest": return p.highest;
      case "lives": return G.state.meta.lives;
      case "totalKarma": return G.state.meta.karma;
      case "land": return (p.estate || {}).land || 0;
      case "disciples": return (p.estate || {}).disciples || 0;
      case "paths": return G.paths.count(p);
      case "pathTier": return G.paths.maxTier(p);
      case "lifestyleTier": return G.lifestyles ? G.lifestyles.tier(p) : 0;
      case "masters": return G.paths.masters(p);
      case "retired": return p.retired ? 1 : 0;
      case "alive": return p.alive ? 1 : 0;
      case "wins": return p.wins || 0;
      case "schoolGrade": return p.school ? p.school.grade || 0 : 0;
      case "schoolPop": return p.school ? p.school.popularity || 0 : 0;
      case "friends": case "rivals": case "pets": case "siblings": case "mentors": case "parentsAlive": case "npcs":
      case "npcAge": case "npcBond": case "npcRealm": case "npcLevel": case "npcMethods": case "npcTalent": case "npcRank": case "rankGap": return G.people ? G.people.value(p, name) : 0;
      case "ageRatio": return p.age / p.lifespan;
      case "qiRatio": {
        const need = G.data.realms[p.realm].need;
        return need == null ? 1 : p.qi / need;
      }
    }
    throw new Error("Unknown condition name: " + name);
  }

  function test(p, expr) {
    const e = parse(expr);
    if (!e) throw new Error("Bad condition: " + expr);
    let r;
    switch (e.name) {
      case "flag": r = U.hasOwn(p.flags, e.arg); break;
      case "since": r = U.hasOwn(p.flags, e.arg) && compare(p.age - p.flags[e.arg], e.op, e.num); break;
      case "root": r = G.data.roots[p.root].name === e.arg; break;
      case "sect": r = e.arg ? p.sect === e.arg : !!p.sect; break;
      case "cause": r = !p.alive && String(p.deathCause || "").toLowerCase().includes(e.arg.toLowerCase()); break;
      case "partner": r = e.arg === "cultivator" ? !!(p.partner && p.partner.cultivator) : e.arg === "mortal" ? !!(p.partner && !p.partner.cultivator) : !!p.partner; break;
      case "item": { const n = G.items.count(p, e.arg); r = e.op ? compare(n, e.op, e.num) : n > 0; break; }
      case "talent": r = G.talents.has(p, e.arg); break;
      case "path": r = G.paths.has(p, e.arg); break;
      case "ethos": r = G.paths.ethos(p, e.arg); break;
      case "lifestyle": r = G.lifestyles ? G.lifestyles.is(p, e.arg) : false; break;
      case "npc": r = G.people ? G.people.test(p, e.arg) : false; break;
      case "school": r = G.school ? G.school.isActive(p) : false; break;
      case "schoolClub": r = !!(p.school && p.school.club); break;
      case "schoolTrack": r = !!(p.school && (e.arg ? p.school.track === e.arg : p.school.track)); break;
      default: r = e.op ? compare(value(p, e.name), e.op, e.num) : !!value(p, e.name);
    }
    return e.neg ? !r : r;
  }

  const testAll = (p, list) => !list || list.every(c => test(p, c));

  // Returns an error message, or null when the expression is valid.
  function validate(expr, rootNames, itemIds, techIds, sectNames) {
    if (typeof expr !== "string") return "condition must be a string";
    const e = parse(expr);
    if (!e) return "cannot parse \"" + expr + "\"";
    switch (e.name) {
      case "flag": return e.arg ? null : "flag needs a name, e.g. flag:master";
      case "since": return e.arg && e.op && e.num !== undefined ? null : "since needs e.g. since:master>=5";
      case "root": return rootNames.includes(e.arg) ? null : "unknown root \"" + e.arg + "\"";
      case "cause": return e.arg ? null : "cause needs text, e.g. cause:old age (matches the cause of death)";
      case "partner": return !e.arg || e.arg === "mortal" || e.arg === "cultivator" ? null : "partner:" + e.arg + " must be partner:mortal or partner:cultivator";
      case "sect": return !e.arg || !sectNames || sectNames.includes(e.arg) ? null : "unknown sect \"" + e.arg + "\" (see data/sects.json)";
      case "item": return itemIds.includes(e.arg) ? null : "unknown item \"" + e.arg + "\" (see data/items.json)";
      case "path": return pathIds.includes(e.arg) ? null : "unknown path \"" + e.arg + "\" (see data/paths.json)";
      case "ethos": return ethosIds.includes(e.arg) ? null : "unknown ethos \"" + e.arg + "\" (see data/paths.json)";
      case "lifestyle": return e.arg && !e.op && lifestyleIds.includes(e.arg) ? null : "unknown lifestyle \"" + e.arg + "\" (see data/lifestyles.json)";
      case "talent": return talentIds.includes(e.arg) ? null : "unknown talent \"" + e.arg + "\" (see data/talents.json)";
      case "npc": return e.arg && !e.op && (NPC_ARGS.includes(e.arg) || npcTraits.includes(e.arg)) ? null : "npc: needs one of " + NPC_ARGS.concat(npcTraits).join(", ") + " (e.g. npc:cultivator)";
      case "school": case "schoolClub": return !e.arg && !e.op ? null : e.name + " takes no argument";
      case "schoolTrack": return !e.arg || ["sect", "merchant", "imperial"].includes(e.arg) ? null : "schoolTrack must be sect, merchant, or imperial";
      default:
        if (!NUM_NAMES.includes(e.name)) return "unknown name \"" + e.name + "\" in \"" + expr + "\"";
        if (e.arg) return "\"" + e.name + "\" does not take a :argument";
        return null;
    }
  }

  // Flag name referenced by an expression (flag: / since:), or null.
  function referencedFlag(expr) {
    const e = parse(expr);
    return e && (e.name === "flag" || e.name === "since") ? e.arg : null;
  }

  G.cond = { setPaths, setTalents, setTraits, setLifestyles, parse, test, testAll, value, validate, referencedFlag, NUM_NAMES, STAT_NAMES };
})();
