"use strict";

const ENGINE_FLAGS = new Set(["hunted", "married", "declinedOffers", "valedictorian", "clubFounder", "imperialScholar", "merchantGuild", "sectPrepGrad", "giantslayer"]);
const RUNTIME_READ_FLAGS = new Set(["tourney"]);
const ENGINE_EVENT_ROOTS = new Set(["duty_humiliation", "duty_watchdog", "tourney_start", "tourney_end1", "sect_manual_offer"]);

function eventWhere(ev, fileOf) { return 'event "' + ev.id + '" (' + (fileOf[ev.id] || "unknown file") + ")"; }

function normalizeComparison(op, n, neg) {
  if (neg) op = ({ ">=": "<", "<=": ">", ">": "<=", "<": ">=", "==": "!=", "!=": "==" })[op] || op;
  if (op === ">") return { min: n, minOpen: true };
  if (op === ">=") return { min: n, minOpen: false };
  if (op === "<") return { max: n, maxOpen: true };
  if (op === "<=") return { max: n, maxOpen: false };
  if (op === "==") return { min: n, max: n, minOpen: false, maxOpen: false };
  if (op === "!=") return { excluded: n };
  return null;
}

function contradiction(conditions, bounds, parse) {
  const ranges = Object.create(null), flags = Object.create(null);
  function tighten(key, c) {
    const r = ranges[key] || (ranges[key] = { min: -Infinity, max: Infinity, minOpen: false, maxOpen: false, excluded: new Set() });
    if (c.min !== undefined && (c.min > r.min || (c.min === r.min && c.minOpen))) { r.min = c.min; r.minOpen = c.minOpen; }
    if (c.max !== undefined && (c.max < r.max || (c.max === r.max && c.maxOpen))) { r.max = c.max; r.maxOpen = c.maxOpen; }
    if (c.excluded !== undefined) r.excluded.add(c.excluded);
    return r.min > r.max || (r.min === r.max && (r.minOpen || r.maxOpen || r.excluded.has(r.min)));
  }
  for (const key of ["age", "realm"]) {
    const min = bounds && bounds["min" + key[0].toUpperCase() + key.slice(1)];
    const max = bounds && bounds["max" + key[0].toUpperCase() + key.slice(1)];
    if (min !== undefined) tighten(key, { min, minOpen: false });
    if (max !== undefined && tighten(key, { max, maxOpen: false })) return key + " bounds do not overlap";
  }
  for (const expression of conditions || []) {
    const p = parse(expression);
    if (!p) continue;
    if (p.name === "flag" && !p.op) {
      const value = !p.neg;
      if (flags[p.arg] !== undefined && flags[p.arg] !== value) return 'both flag:' + p.arg + " and its negation are required";
      flags[p.arg] = value;
      continue;
    }
    if (["age", "realm", "since"].includes(p.name) && p.op && p.num !== undefined) {
      const c = normalizeComparison(p.op, p.num, p.neg);
      if (c && tighten(p.name === "since" ? "since:" + p.arg : p.name, c)) return 'contradictory ' + (p.name === "since" ? "since:" + p.arg : p.name) + " conditions";
    }
  }
  return null;
}

function lintEvents({ events, fileOf, missions, poolWeights, parse, knownReads }) {
  const warnings = [], errors = [], eventById = new Map(events.map(e => [e.id, e]));
  const readers = new Map(), writers = new Map(), npcWriters = new Map();
  const edgeMap = new Map(events.map(e => [e.id, []]));
  function warn(where, message) { warnings.push(where + ": " + message); }
  for (const ref of knownReads || []) {
    if (!readers.has(ref.flag)) readers.set(ref.flag, []);
    readers.get(ref.flag).push(ref.where);
  }
  function recordConditions(list, where) {
    for (const text of list || []) {
      const p = parse(text);
      if (!p) continue;
      const ref = p.name === "flag" || p.name === "since" ? p.arg : null;
      if (ref) {
        if (!readers.has(ref)) readers.set(ref, []);
        readers.get(ref).push(where);
      }
    }
  }
  function scanEffects(fx, where, owner, scope) {
    if (!fx || typeof fx !== "object") return;
    for (const flag of fx.setFlags || []) {
      const table = scope === "npc" ? npcWriters : writers;
      if (!table.has(flag)) table.set(flag, []);
      table.get(flag).push(where);
    }
    if (fx.next) for (const id of [].concat(fx.next)) if (edgeMap.has(owner.id)) edgeMap.get(owner.id).push(id);
    if (fx.npc && fx.npc.setFlags) scanEffects({ setFlags: fx.npc.setFlags }, where + " NPC", owner, "npc");
  }
  for (const ev of events) {
    const where = eventWhere(ev, fileOf);
    const eventCond = (ev.if || []).slice();
    const bad = contradiction(eventCond, ev, parse);
    if (bad) warn(where, "event conditions are provably impossible: " + bad);
    recordConditions(eventCond, where);
    for (let ci = 0; ci < (ev.choices || []).length; ci++) {
      const choice = ev.choices[ci], cw = where + " choice " + (ci + 1);
      const conditions = eventCond.concat(choice.if || []);
      const impossible = contradiction(conditions, ev, parse);
      if (impossible) warn(cw, "choice is provably unreachable: " + impossible);
      recordConditions(choice.if, cw);
      for (let oi = 0; oi < (choice.outcomes || []).length; oi++) {
        const outcome = choice.outcomes[oi], ow = cw + " outcome " + (oi + 1);
        const outcomeBad = contradiction(conditions.concat(outcome.if || []), ev, parse);
        if (outcomeBad) warn(ow, "outcome is provably unreachable: " + outcomeBad);
        recordConditions(outcome.if, ow);
        scanEffects(outcome.effects, ow, ev, "player");
        if (outcome.npc && outcome.npc.setFlags) scanEffects({ setFlags: outcome.npc.setFlags }, ow, ev, "npc");
      }
    }
  }

  const roots = new Set(ENGINE_EVENT_ROOTS);
  for (const ev of events) if (!ev.mission && (ev.weight === undefined || ev.weight > 0) && (poolWeights[ev.pool || "life"] || 0) > 0) roots.add(ev.id);
  for (const mission of missions || []) if (mission.event) roots.add(mission.event);
  const reachable = new Set(), queue = Array.from(roots).filter(id => eventById.has(id));
  while (queue.length) {
    const id = queue.shift();
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const next of edgeMap.get(id) || []) if (eventById.has(next) && !reachable.has(next)) queue.push(next);
  }
  for (const ev of events) {
    const runtimeManaged = /^(?:tf_|ti_|tourney_)/.test(ev.id);
    if (!reachable.has(ev.id) && !runtimeManaged) warn(eventWhere(ev, fileOf), "event has no random, mission, engine, or reachable next-entry path");
  }

  for (const [flag, refs] of readers) {
    const engineSet = ENGINE_FLAGS.has(flag) || (flag.startsWith("seen_") && eventById.has(flag.slice(5)));
    if (!writers.has(flag) && !engineSet) errors.push(refs[0] + ': player flag "' + flag + '" has no known writer');
  }
  for (const [flag, sites] of writers) if (!readers.has(flag) && !RUNTIME_READ_FLAGS.has(flag) && !flag.startsWith("seen_")) warn(sites[0], 'player flag "' + flag + '" is written but never read');
  // NPC flags are consumed by people/sect logic rather than the player's `flag:` conditions;
  // keep their writers scoped separately, but do not guess that they are unused.
  return { warnings, errors };
}

module.exports = { contradiction, lintEvents };
