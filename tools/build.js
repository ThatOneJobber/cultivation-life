#!/usr/bin/env node
/* Validates everything in data/ and bundles it into data/bundle.js.
   The browser loads bundle.js (a plain script), which is why the game works
   when you just double-click index.html.

   Usage:  node tools/build.js
   Run it after editing any file in data/. It exits with an error if the data is broken. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const eventLint = require("./event-lint.js");

const ROOT = path.join(__dirname, "..");
const errors = [];
const semanticWarnings = [];
const err = (where, msg) => errors.push(where + ": " + msg);

function readJson(rel) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }
  catch (e) { err(rel, "cannot read/parse JSON (" + e.message + ")"); return null; }
}

const realms = readJson("data/realms.json");
const roots = readJson("data/roots.json");
const flavor = readJson("data/flavor.json");
const items = readJson("data/items.json");
const balance = readJson("data/balance.json");
const sects = readJson("data/sects.json");
const missions = readJson("data/missions.json");
const karma = readJson("data/karma.json");
const achievements = readJson("data/achievements.json");
const enemies = readJson("data/enemies.json");
const people = readJson("data/people.json");
const activities = readJson("data/activities.json");
const talents = readJson("data/talents.json");
const paths = readJson("data/paths.json");
const skillsData = readJson("data/skills.json");
const skillFx = readJson("data/skillfx.json");
const status = readJson("data/status.json");
const dungeons = readJson("data/dungeons.json");
const chronicle = readJson("data/chronicle.json");
const strategies = readJson("data/strategies.json");
const quests = readJson("data/quests.json");
const school = readJson("data/school.json");
const characters = readJson("data/characters.json");
const lifestyles = readJson("data/lifestyles.json");
const eventFiles = fs.readdirSync(path.join(ROOT, "data/events")).filter(f => f.endsWith(".json")).sort();
const events = [];
const eventFileOf = {};
const storyletFiles = balance && balance.storylets && balance.storylets.filePools || {};
for (const f of eventFiles) {
  const list = readJson("data/events/" + f);
  if (!Array.isArray(list)) { if (list) err("data/events/" + f, "must contain an array of events"); continue; }
  const filePool = storyletFiles[f.replace(/\.json$/, "")];
  if (!filePool) err("data/balance.json storylets.filePools", "missing pool for event file " + f);
  for (const ev of list) { if (ev && !ev.pool && filePool) ev.pool = filePool; events.push(ev); eventFileOf[ev && ev.id] = f; }
}
for (const key of Object.keys(storyletFiles)) if (!eventFiles.some(f => f.replace(/\.json$/, "") === key)) err("data/balance.json storylets.filePools", "unknown event file " + key);
if (errors.length) done();

/* Load the real helper modules so validation matches the game exactly. */
const ctx = vm.createContext({ console });
vm.runInContext("globalThis.Game = {}", ctx);
for (const f of ["js/util.js", "js/items.js", "js/stats.js", "js/conditions.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const cond = ctx.Game.cond;
const SLOTS = ctx.Game.items.SLOTS;
const MOD_KEYS = ctx.Game.items.MOD_KEYS;
if (people && Array.isArray(people.traits)) cond.setTraits(people.traits);
if (talents && Array.isArray(talents.talents)) cond.setTalents(talents.talents.map(t => t.id));
if (paths && Array.isArray(paths.paths)) cond.setPaths(paths.paths.map(x => x.id), Object.keys(paths.ethos || {}));
if (lifestyles && Array.isArray(lifestyles.lifestyles)) cond.setLifestyles(lifestyles.lifestyles.map(l => l.id));
const LIFESTYLE_TAGS = (lifestyles && Array.isArray(lifestyles.tags)) ? lifestyles.tags : [];
function checkStyle(st, where) {
  if (st === undefined) return;
  if (Array.isArray(st)) {
    st.forEach(t => { if (typeof t !== "string" || !LIFESTYLE_TAGS.includes(t)) err(where, "style: unknown tag \"" + t + "\" (see data/lifestyles.json)"); });
  } else if (st && typeof st === "object") {
    for (const k of Object.keys(st)) {
      if (!LIFESTYLE_TAGS.includes(k)) err(where, "style: unknown tag \"" + k + "\"");
      else if (!Number.isFinite(st[k])) err(where, "style." + k + " must be a number");
    }
  } else err(where, "style must be an array of tags or a tag->number map");
}
const rootNames = roots.map(r => r.name);
const sectNames = Array.isArray(sects) ? sects.map(s => s && s.name) : [];

/* ---------- validate realms / roots / flavor ---------- */
realms.forEach((r, i) => {
  const w = "data/realms.json[" + i + "]";
  if (typeof r.name !== "string") err(w, "needs a name");
  if (i < realms.length - 1 && !(r.need > 0)) err(w, "needs a positive \"need\" (qi to break through)");
  if (i === realms.length - 1 && r.need !== null) err(w, "the final realm must have \"need\": null");
  if (typeof r.life !== "number") err(w, "needs a numeric \"life\" bonus");
});
roots.forEach((r, i) => {
  if (typeof r.name !== "string" || typeof r.mult !== "number" || typeof r.brk !== "number") err("data/roots.json[" + i + "]", "needs name, mult, brk");
});
if (!Array.isArray(flavor.names) || !flavor.names.length) err("data/flavor.json", "needs a non-empty \"names\" array");
for (const k of ["partnerNames", "childNames"]) if (!Array.isArray(flavor[k]) || !flavor[k].length) err("data/flavor.json", "needs a non-empty \"" + k + "\" array");
if (!Array.isArray(flavor.quiet) || !flavor.quiet.length) err("data/flavor.json", "needs a non-empty \"quiet\" array");

/* ---------- validate balance ---------- */
const BALANCE_PATHS = [
  "eventChance", "eventPacing.hardshipDecayPerYear", "eventPacing.maxHardship", "eventPacing.weightPenaltyPerPoint", "eventPacing.minimumWeightFactor",
  "regen.min", "regen.max", "regen.perRealm", "oldAge.start", "oldAge.drainMin", "oldAge.drainMax",
  "seclusion.qiBonus", "seclusion.eventChance", "seclusion.stopBelowHealth",
  "meditation.riskChance", "meditation.riskDamageMin", "meditation.riskDamageMax",
  "breakthrough.base", "breakthrough.failDamageMin", "breakthrough.failDamageMax", "breakthrough.successHeal",
  "karma.lifespanPerKarma", "karma.lifespanCap", "karma.luckPerKarma", "karma.luckCap",
  "karma.payout.realm", "karma.payout.ageDivisor", "karma.payout.alignmentDivisor", "karma.payout.alignmentCap", "karma.payout.retireBonus"
];
const getPath = (o, p) => p.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
for (const p of BALANCE_PATHS) if (!Number.isFinite(getPath(balance, p))) err("data/balance.json", "\"" + p + "\" must be a number");
for (const [a, b] of [["regen.min", "regen.max"], ["oldAge.drainMin", "oldAge.drainMax"], ["meditation.riskDamageMin", "meditation.riskDamageMax"], ["breakthrough.failDamageMin", "breakthrough.failDamageMax"]]) {
  if (getPath(balance, a) > getPath(balance, b)) err("data/balance.json", a + " is greater than " + b);
}
for (const p of ["eventChance", "secondEventChance", "seclusion.eventChance", "meditation.riskChance", "oldAge.start"]) {
  const v = getPath(balance, p);
  if (Number.isFinite(v) && (v < 0 || v > 1)) err("data/balance.json", "\"" + p + "\" must be between 0 and 1");
}
{
  const ep = balance.eventPacing, w = "data/balance.json eventPacing";
  if (!ep || typeof ep !== "object") err("data/balance.json", "needs an eventPacing section");
  else {
    if (!Number.isFinite(ep.hardshipDecayPerYear) || ep.hardshipDecayPerYear < 0) err(w, "hardshipDecayPerYear must be 0 or more");
    if (!Number.isFinite(ep.maxHardship) || ep.maxHardship <= 0) err(w, "maxHardship must be above 0");
    if (!Number.isFinite(ep.weightPenaltyPerPoint) || ep.weightPenaltyPerPoint < 0 || ep.weightPenaltyPerPoint > 1) err(w, "weightPenaltyPerPoint must be between 0 and 1");
    if (!Number.isFinite(ep.minimumWeightFactor) || ep.minimumWeightFactor < 0 || ep.minimumWeightFactor > 1) err(w, "minimumWeightFactor must be between 0 and 1");
  }
}
{
  const st = balance.storylets, w = "data/balance.json storylets";
  if (!st || typeof st !== "object") err("data/balance.json", "needs a storylets section");
  else {
    if (!st.poolWeights || typeof st.poolWeights !== "object" || Array.isArray(st.poolWeights)) err(w, "poolWeights must be an object of pool weights");
    else Object.entries(st.poolWeights).forEach(([id, n]) => { if (!Number.isFinite(n) || n < 0) err(w, "pool weight " + id + " must be 0 or more"); });
    if (!Number.isFinite(st.conditionSalience) || st.conditionSalience < 0 || !Number.isFinite(st.boundSalience) || st.boundSalience < 0 || !Number.isFinite(st.onceSalience) || st.onceSalience < 0) err(w, "salience increments must be non-negative numbers");
    if (!Number.isInteger(st.maxSalience) || st.maxSalience < 1 || st.maxSalience > 20) err(w, "maxSalience must be an integer from 1 to 20");
    if (!Number.isFinite(st.lowerSalienceChance) || st.lowerSalienceChance < 0 || st.lowerSalienceChance > 1) err(w, "lowerSalienceChance must be between 0 and 1");
    if (!st.filePools || typeof st.filePools !== "object" || Array.isArray(st.filePools)) err(w, "filePools must map each event file to a pool");
    else for (const [file, pool] of Object.entries(st.filePools)) if (typeof pool !== "string" || !st.poolWeights[pool]) err(w, "file " + file + " has unknown/disabled pool " + pool);
  }
}

/* ---------- validate items ---------- */
const EFFECT_NUM = ["health", "hearts", "intelligence", "luck", "karma", "looks", "social", "charisma", "ruthlessness", "detachment", "influence", "proficiency", "river", "steel", "body", "mind", "qi", "gold", "lifespan"];
const USE_KEYS = ["health", "hearts", "intelligence", "luck", "karma", "looks", "social", "charisma", "ruthlessness", "detachment", "influence", "proficiency", "river", "steel", "body", "mind", "qi", "lifespan", "detox"];
const itemIds = [];

function checkUnknown(obj, allowed, where) {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(where, "unknown key \"" + k + "\" (allowed: " + allowed.join(", ") + ")");
}
function checkValue(v, key, where) {
  if (typeof v === "number") return;
  if (Array.isArray(v)) { if (v.length !== 2 || !v.every(Number.isFinite) || v[0] > v[1]) err(where, key + ": a range must be [min, max]"); return; }
  if (v === "-all") return;
  if (v && typeof v === "object") { checkUnknown(v, ["base", "perRealm"], where + "." + key); return; }
  err(where, key + ": must be a number, [min,max], {base,perRealm}, or \"-all\"");
}

if (!Array.isArray(items)) err("data/items.json", "must be an array");
else items.forEach(it => {
  const w = "item \"" + (it && it.id) + "\" (data/items.json)";
  checkUnknown(it, ["id", "name", "type", "slot", "desc", "use", "onBreakthrough", "mods", "price", "minRealm", "tox", "set", "style"], w);
  checkStyle(it.style, w);
  if (typeof it.id !== "string" || !/^[a-z0-9_]+$/.test(it.id)) err(w, "\"id\" must be lowercase letters/numbers/underscores");
  else if (itemIds.includes(it.id)) err(w, "duplicate id");
  itemIds.push(it.id);
  if (typeof it.name !== "string" || !it.name) err(w, "needs a \"name\"");
  if (typeof it.desc !== "string" || !it.desc) err(w, "needs a \"desc\" (what the player reads)");
  if (it.minRealm !== undefined && !(Number.isInteger(it.minRealm) && it.minRealm >= 0 && it.minRealm < realms.length)) err(w, "\"minRealm\" must be a valid realm index");
  if (it.price !== undefined && !(Number.isInteger(it.price) && it.price > 0)) err(w, "\"price\" must be a positive whole number (only items with a price appear in the market)");
  if (it.type === "consumable") {
    if (it.slot || it.mods) err(w, "consumables cannot have \"slot\" or \"mods\"");
    if (it.use !== undefined) {
      checkUnknown(it.use, USE_KEYS, w + " use");
      for (const k of USE_KEYS) if (it.use[k] !== undefined) checkValue(it.use[k], k, w);
    }
    if (it.onBreakthrough !== undefined && !(it.onBreakthrough > 0 && it.onBreakthrough <= 1)) err(w, "\"onBreakthrough\" must be between 0 and 1");
  } else if (it.type === "equipment") {
    if (it.set !== undefined && !(balance.equipment && balance.equipment.sets && balance.equipment.sets[it.set])) err(w, "unknown set " + it.set);
    if (!SLOTS.includes(it.slot)) err(w, "\"slot\" must be one of " + SLOTS.join(", "));
    if (it.use || it.onBreakthrough) err(w, "equipment cannot have \"use\" or \"onBreakthrough\"");
    if (!it.mods || typeof it.mods !== "object" || !Object.keys(it.mods).length) err(w, "equipment needs \"mods\"");
    else {
      checkUnknown(it.mods, MOD_KEYS, w + " mods");
      for (const k of Object.keys(it.mods)) if (typeof it.mods[k] !== "number") err(w, "mods." + k + " must be a number");
    }
  } else err(w, "\"type\" must be \"consumable\" or \"equipment\"");
});

const techIds = paths.paths.filter(d => d.kind === "method").map(d => d.id); // method ids (for enemy move lists)
const techniques = [];

/* ---------- validate events ---------- */
const EVENT_KEYS = ["id", "text", "minAge", "maxAge", "minRealm", "maxRealm", "weight", "pacing", "pool", "salience", "once", "if", "with", "mission", "choices"];
const CHOICE_KEYS = ["label", "if", "style", "outcomes"];
const OUTCOME_KEYS = ["chance", "scale", "bonus", "if", "text", "effects", "npc"];
const EFFECT_KEYS = EFFECT_NUM.concat(["merit", "bond", "partner", "child", "trainChild", "losePartner", "items", "forgetPath", "battle", "setFlags", "sect", "leaveSect", "die", "meet", "meetStatic", "npc", "next", "audition", "offers", "sectManuals", "cast", "castBond", "tourney", "detox", "learnPath", "status", "cureStatus", "estate", "raid", "raidStep", "learnStrategy", "lifestyle"]);
const REL_IDS = people && people.relations ? Object.keys(people.relations) : [];
const NPC_OPS = ["bond", "talent", "level", "realm", "die", "leave", "rel", "setFlags", "teach", "cultivator", "marry"];
const SCALE_KEYS = cond.NUM_NAMES;

const seenIds = new Set();
const setFlags = new Set();
const flagRefs = [];
const nextRefs = [];

function checkConds(list, where) {
  if (list === undefined) return;
  if (!Array.isArray(list)) return err(where, "\"if\" must be an array of strings");
  for (const c of list) {
    const e = cond.validate(c, rootNames, itemIds, techIds, sectNames);
    if (e) err(where, e);
    const flag = cond.referencedFlag(c);
    if (flag) flagRefs.push({ flag, where });
  }
}

/* The "effects" object of an outcome or a rank reward. */
function checkEffects(fx, ow) {
  if (!fx || typeof fx !== "object" || Array.isArray(fx)) return err(ow, "effects must be an object");
  checkUnknown(fx, EFFECT_KEYS, ow + " effects");
  for (const k of EFFECT_NUM.concat(["merit", "bond"])) if (fx[k] !== undefined) {
    checkValue(fx[k], k, ow);
    if (fx[k] === "-all" && !["gold", "qi"].includes(k)) err(ow, "\"-all\" only works for gold and qi");
  }
  if (fx.items !== undefined) {
    if (!fx.items || typeof fx.items !== "object" || Array.isArray(fx.items)) err(ow, "items must be an object like { \"healing_pill\": 2 }");
    else for (const id of Object.keys(fx.items)) {
      if (!itemIds.includes(id)) err(ow, "items: unknown item \"" + id + "\" (see data/items.json)");
      if (!Number.isInteger(fx.items[id]) || fx.items[id] === 0) err(ow, "items." + id + " must be a non-zero whole number (negative removes)");
    }
  }
  if (fx.battle !== undefined) {
    const bt = fx.battle, bw = ow + " battle";
    if (!bt || typeof bt !== "object" || Array.isArray(bt)) err(ow, "battle must be an object");
    else {
      checkUnknown(bt, ["enemy", "realm", "relative", "lethal", "canFlee", "win", "lose", "flee"], bw);
      const en = bt.enemy, ids = (enemies || []).map(e => e.id);
      if (typeof en === "string") { if (!ids.includes(en)) err(bw, "unknown enemy \"" + en + "\" (see data/enemies.json)"); }
      else if (Array.isArray(en)) { if (!en.length || !en.every(x => ids.includes(x))) err(bw, "enemy list must hold ids from data/enemies.json"); }
      else if (en && typeof en === "object") {
        checkUnknown(en, ["kind", "offset", "npc", "cast"], bw + " enemy");
        if (en.cast !== undefined && !["rich", "bully", "friend", "crush", "genius", "foe"].includes(en.cast)) err(bw, "enemy.cast must be rich, bully, friend, crush or genius");
        if (en.npc !== undefined && en.npc !== true) err(bw, "enemy.npc must be true (fight the person this event or action is about)");
        if (en.kind !== undefined && !en.npc && !(enemies || []).some(e => e.kind === en.kind)) err(bw, "no enemy of kind \"" + en.kind + "\"");
        if (en.offset !== undefined && !Number.isInteger(en.offset)) err(bw, "enemy.offset must be a whole number");
      } else err(bw, "needs \"enemy\": an id, a list of ids, or { \"kind\": \"beast\", \"offset\": 0 }");
      if (bt.realm !== undefined && !Number.isInteger(bt.realm)) err(bw, "realm must be a whole number (raises or lowers the enemy's realm)");
      ["win", "lose", "flee"].forEach(k => {
        const o = bt[k];
        if (o === undefined) return;
        if (!o || typeof o !== "object") { err(bw, k + " must be { \"text\": ..., \"effects\": {...} }"); return; }
        checkUnknown(o, ["text", "effects"], bw + " " + k);
        if (o.effects) { if (o.effects.battle || o.effects.die && k === "win") err(bw, k + " effects cannot start a battle"); checkEffects(o.effects, bw + " " + k); }
      });
    }
  }
  if (fx.forgetPath !== undefined) {
    if (fx.forgetPath !== "all" && !(Array.isArray(fx.forgetPath) && fx.forgetPath.every(id => paths.paths.some(x => x.id === id)))) err(ow, "forgetPath must be \"all\" or a list of path ids");
  }
  if (fx.setFlags !== undefined) {
    if (!Array.isArray(fx.setFlags) || !fx.setFlags.every(s => typeof s === "string")) err(ow, "setFlags must be an array of strings");
    else fx.setFlags.forEach(f => setFlags.add(f));
  }
  if (fx.sect !== undefined && !sectNames.includes(fx.sect)) err(ow, "sect: unknown sect \"" + fx.sect + "\" (see data/sects.json)");
  if (fx.partner !== undefined && !["mortal", "cultivator"].includes(fx.partner)) err(ow, "partner must be \"mortal\" or \"cultivator\"");
  if (fx.child !== undefined && fx.child !== true) err(ow, "child must be true");
  if (fx.losePartner !== undefined && fx.losePartner !== true) err(ow, "losePartner must be true");
  if (fx.trainChild !== undefined && !Number.isFinite(fx.trainChild)) err(ow, "trainChild must be a number");
  if (fx.meet !== undefined) {
    const m = fx.meet;
    if (!m || typeof m !== "object" || Array.isArray(m)) err(ow, "meet must be an object like { \"rel\": \"friend\" }");
    else {
      checkUnknown(m, ["rel", "cultivator", "realm", "species", "bond"], ow + " meet");
      if (!["friend", "rival", "mentor", "pet"].includes(m.rel)) err(ow, "meet.rel must be friend, rival, mentor or pet");
      if (m.species !== undefined && !(people.pets || []).some(x => x.id === m.species)) err(ow, "meet.species: unknown pet \"" + m.species + "\"");
      if (m.realm !== undefined && m.realm !== "same" && !Number.isInteger(m.realm)) err(ow, "meet.realm must be \"same\" or a whole number offset");
    }
  }
  if (fx.meetStatic !== undefined) {
    if (typeof fx.meetStatic !== "string" || !characters || !(characters.characters || []).some(c => c.id === fx.meetStatic)) err(ow, "meetStatic: unknown character \"" + fx.meetStatic + "\"");
  }
  if (fx.npc !== undefined) {
    const n = fx.npc;
    if (!n || typeof n !== "object" || Array.isArray(n)) err(ow, "npc must be an object like { \"bond\": 5 }");
    else {
      checkUnknown(n, NPC_OPS, ow + " npc");
      if (n.bond !== undefined) checkValue(n.bond, "bond", ow + " npc");
      if (n.rel !== undefined && !["friend", "rival", "mentor"].includes(n.rel)) err(ow, "npc.rel must be friend, rival or mentor");
      for (const k of ["die", "leave", "teach", "cultivator", "marry"]) if (n[k] !== undefined && (k === "die" ? typeof n[k] !== "string" : n[k] !== true)) err(ow, "npc." + k + (k === "die" ? " must be text (the cause)" : " must be true"));
      for (const k of ["level", "realm"]) if (n[k] !== undefined && !Number.isInteger(n[k])) err(ow, "npc." + k + " must be a whole number");
      if (n.talent !== undefined) checkValue(n.talent, "talent", ow + " npc");
      if (n.setFlags !== undefined && !(Array.isArray(n.setFlags) && n.setFlags.every(s => typeof s === "string"))) err(ow, "npc.setFlags must be an array of strings");
    }
  }
  if (fx.next !== undefined && typeof fx.next !== "string" && !(Array.isArray(fx.next) && fx.next.length && fx.next.every(x => typeof x === "string"))) err(ow, "next must be an event id or a list of ids");
  else if (fx.next !== undefined) [].concat(fx.next).forEach(id => nextRefs.push({ id, where: ow }));
  if (fx.cast !== undefined && fx.cast !== true) err(ow, "cast must be true");
  if (fx.tourney !== undefined && !["start", "draw", "win", "lose"].includes(fx.tourney)) err(ow, "tourney must be start, draw, win or lose");
  if (fx.castBond !== undefined && (typeof fx.castBond !== "object" || Object.keys(fx.castBond).some(k => !["rich", "bully", "friend", "crush", "genius"].includes(k) || typeof fx.castBond[k] !== "number"))) err(ow, "castBond must map cast roles to numbers");
  if (fx.offers !== undefined && !(Number.isInteger(fx.offers) && fx.offers >= 1 && fx.offers <= 5)) err(ow, "offers must be a placement from 1 to 5");
  if (fx.learnPath !== undefined) {
    const lp = fx.learnPath, ok = id => paths.paths.some(x => x.id === id && (x.kind === "base" || x.kind === "method")), gn = paths.config.grades.length;
    if (Array.isArray(lp)) { if (!lp.every(ok)) err(ow, "learnPath list has an unknown or unlearnable id"); }
    else if (lp && typeof lp === "object") {
      checkUnknown(lp, ["grade", "type", "method", "noMethod"], ow + " learnPath");
      if (lp.grade !== undefined && !(Array.isArray(lp.grade) && lp.grade.length === 2 && lp.grade[0] >= 1 && lp.grade[1] <= gn && lp.grade[0] <= lp.grade[1])) err(ow, "learnPath.grade must be [min, max] within 1-" + gn);
      if (lp.type !== undefined && !Object.prototype.hasOwnProperty.call(paths.config.types, lp.type)) err(ow, "learnPath.type must be one of: " + Object.keys(paths.config.types).join(", "));
    } else if (!(lp === "random" || ok(lp))) err(ow, "learnPath must be a path or method id, \"random\", a list of ids, or { grade: [a, b], type, method }");
  }
  if (fx.raid !== undefined && !(["random", "gate"].includes(fx.raid) || dungeons.dungeons.some(d => d.id === fx.raid))) err(ow, "unknown raid " + fx.raid);
  if (fx.learnStrategy !== undefined && fx.learnStrategy !== "random" && !strategies.strategies.some(d => d.id === fx.learnStrategy)) err(ow, "unknown strategy " + fx.learnStrategy);
  if (fx.lifestyle !== undefined && !["reaffirm", "shift", "clear"].includes(fx.lifestyle)) err(ow, "unknown lifestyle action " + fx.lifestyle);
  if (fx.status !== undefined && !status.statuses.some(s => s.id === fx.status)) err(ow, "unknown status " + fx.status);
  if (fx.cureStatus !== undefined && fx.cureStatus !== "all" && !status.statuses.some(s => s.id === fx.cureStatus)) err(ow, "unknown status " + fx.cureStatus);
  if (fx.audition !== undefined) {
    const au = fx.audition, nm = typeof au === "string" ? au : au && au.sect;
    if (!sectNames.includes(nm)) err(ow, "audition: unknown sect \"" + nm + "\"");
    if (typeof au === "object" && au.bonus !== undefined && !Number.isFinite(au.bonus)) err(ow, "audition.bonus must be a number");
  }
  if (fx.leaveSect !== undefined && fx.leaveSect !== true) err(ow, "leaveSect must be true");
  if (fx.die !== undefined && typeof fx.die !== "string") err(ow, "die must be a string (the cause of death)");
}

/* Outcomes are shared by events and missions. `cw` names where they live (for messages). */
function checkOutcomes(outcomes, cw) {
  outcomes.forEach((o, oi) => {
    const ow = cw + " outcome " + (oi + 1);
    checkUnknown(o, OUTCOME_KEYS, ow);
    if (o.chance !== undefined && !(o.chance >= 0 && o.chance <= 1)) err(ow, "\"chance\" must be between 0 and 1");
    if (o.scale !== undefined) {
      if (o.chance === undefined) err(ow, "\"scale\" needs a \"chance\" to scale");
      for (const k of Object.keys(o.scale || {})) {
        if (!SCALE_KEYS.includes(k)) err(ow, "scale: unknown name \"" + k + "\"");
        else if (typeof o.scale[k] !== "number") err(ow, "scale." + k + " must be a number");
      }
    }
    if (o.bonus !== undefined) {
      if (!Array.isArray(o.bonus)) err(ow, "\"bonus\" must be an array of {if, add}");
      else o.bonus.forEach(b => { checkUnknown(b, ["if", "add"], ow + " bonus"); checkConds(b.if, ow + " bonus"); if (typeof b.add !== "number") err(ow, "bonus needs a numeric \"add\""); });
    }
    checkConds(o.if, ow);
    if (typeof o.text !== "string" || !o.text) err(ow, "needs \"text\"");
    checkEffects(o.effects || {}, ow);
    if (o.npc !== undefined) checkEffects({ npc: o.npc }, ow);
  });
  const last = outcomes[outcomes.length - 1];
  if (last.chance !== undefined || last.if !== undefined) err(cw, "the LAST outcome must be a fallback: no \"chance\" and no \"if\"");
}

for (const ev of events) {
  const w = "event \"" + (ev && ev.id) + "\" (" + eventFileOf[ev && ev.id] + ")";
  if (!ev || typeof ev !== "object") { err("events", "an entry is not an object"); continue; }
  checkUnknown(ev, EVENT_KEYS, w);
  if (typeof ev.id !== "string" || !/^[a-z0-9_]+$/.test(ev.id)) err(w, "\"id\" must be lowercase letters/numbers/underscores");
  else if (seenIds.has(ev.id)) err(w, "duplicate id");
  seenIds.add(ev.id);
  if (typeof ev.text !== "string" || !ev.text) err(w, "needs \"text\"");
  if (ev.pool !== undefined && (!balance.storylets || !balance.storylets.poolWeights || !Object.prototype.hasOwnProperty.call(balance.storylets.poolWeights, ev.pool))) err(w, "pool must name a configured storylets.poolWeights entry");
  if (ev.salience !== undefined && (!Number.isInteger(ev.salience) || ev.salience < 0 || ev.salience > 5)) err(w, "salience must be an integer from 0 to 5");
  for (const k of ["minAge", "maxAge", "minRealm", "maxRealm", "weight"]) if (ev[k] !== undefined && typeof ev[k] !== "number") err(w, "\"" + k + "\" must be a number");
  if (ev.weight !== undefined && ev.weight < 0) err(w, "weight must be 0 or more (0 disables random selection)");
  if (ev.pacing !== undefined) {
    const pw = w + " pacing";
    if (!ev.pacing || typeof ev.pacing !== "object" || Array.isArray(ev.pacing)) err(pw, "must be an object");
    else {
      checkUnknown(ev.pacing, ["hardship", "cooldownYears"], pw);
      if (ev.pacing.hardship !== undefined && (!Number.isInteger(ev.pacing.hardship) || ev.pacing.hardship < 0 || ev.pacing.hardship > 3)) err(pw, "hardship must be an integer from 0 to 3");
      if (ev.pacing.cooldownYears !== undefined && (!Number.isInteger(ev.pacing.cooldownYears) || ev.pacing.cooldownYears < 0 || ev.pacing.cooldownYears > 50)) err(pw, "cooldownYears must be an integer from 0 to 50");
    }
  }
  if (ev.minAge !== undefined && ev.maxAge !== undefined && ev.minAge > ev.maxAge) err(w, "minAge is greater than maxAge");
  if (ev.minRealm !== undefined && ev.maxRealm !== undefined && ev.minRealm > ev.maxRealm) err(w, "minRealm is greater than maxRealm");
  for (const k of ["minRealm", "maxRealm"]) if (ev[k] !== undefined && (ev[k] < 0 || ev[k] >= realms.length)) err(w, k + " is not a valid realm index");
  checkConds(ev.if, w);
  if (ev.with !== undefined) {
    const wi = ev.with;
    if (!wi || typeof wi !== "object" || Array.isArray(wi)) err(w, "\"with\" must be { \"rel\": ..., \"if\": [...] }");
    else {
      checkUnknown(wi, ["rel", "if"], w + " with");
      const rels = Array.isArray(wi.rel) ? wi.rel : [wi.rel];
      if (!rels.length || !rels.every(r => ["any", "parent"].concat(REL_IDS).includes(r))) err(w, "with.rel must be any, parent or one of: " + REL_IDS.join(", "));
      checkConds(wi.if, w + " with");
    }
  } else if ((JSON.stringify(ev.choices) || "").match(/"npc"|npc[A-Z:]/) || (!JSON.stringify(ev.choices).includes("\"meet\"") && (JSON.stringify(ev.choices) || "").includes("{name}"))) err(w, "uses {name} or npc conditions/effects but has no \"with\" clause");
  if (!Array.isArray(ev.choices) || !ev.choices.length) { err(w, "needs at least one choice"); continue; }
  ev.choices.forEach((c, ci) => {
    const cw = w + " choice " + (ci + 1);
    checkUnknown(c, CHOICE_KEYS, cw);
    if (typeof c.label !== "string" || !c.label) err(cw, "needs a \"label\"");
    checkStyle(c.style, cw);
    checkConds(c.if, cw);
    if (!Array.isArray(c.outcomes) || !c.outcomes.length) { err(cw, "needs at least one outcome"); return; }
    checkOutcomes(c.outcomes, cw);
  });
}

for (const r of nextRefs) if (!events.some(e => e && e.id === r.id)) err(r.where, "next: unknown event \"" + r.id + "\"");
/* ---------- validate paths ---------- */
if (paths && Array.isArray(paths.paths) && skillsData && skillFx) {
  // data/skills.json lists each manual's skills; the game reads them as part of the manual.
  Object.keys(skillsData).forEach(id => { if (!paths.paths.some(x => x.id === id)) err("data/skills.json", "skills for unknown manual " + id); });
  paths.paths.forEach(d => {
    checkStyle(d.style, "data/paths.json path " + (d && d.id)); d.skills = skillsData[d.id] || []; });
}
if (!paths || !Array.isArray(paths.paths) || !paths.config || !paths.ethos) err("data/paths.json", "must have config, ethos and paths");
else {
  const pw = "data/paths.json", ids = new Set(paths.paths.map(x => x.id)), sk = new Set(), MODS = ["power", "guard", "regen", "qiMult", "breakBonus", "luck", "intelligence", "meditation", "safety", "vitality"];
  const TYPES = ["attack", "defense", "support", "vitality", "cultivation"], FXIDS = Object.keys((skillFx && skillFx.effects) || {}), RANKS = paths.config.tierNames.length;
  paths.paths.forEach(d => {
    checkStyle(d.style, pw + " path " + (d && d.id));
    const w = pw + " path " + d.id;
    if (ids.size !== paths.paths.length) err(pw, "duplicate path id");
    if (!["base", "evolved", "hybrid", "method"].includes(d.kind)) err(w, "kind must be base, evolved, hybrid or method");
    if (d.kind !== "common") {
      const first = d.tierStart || 1, skillsOf = d.skills || [];
      for (let t = first; t <= RANKS; t++) if (skillsOf.filter(s => s.tier === t).length < 3) err(w, "rank " + t + " needs at least 3 skills in data/skills.json");
      skillsOf.forEach(s => {
        if (sk.has(s.id)) err(w, "duplicate skill id " + s.id);
        sk.add(s.id);
        if (!s.name || !(s.tier >= 1 && s.tier <= RANKS)) err(w, "skill " + s.id + " needs name and tier");
        if (s.type && !TYPES.includes(s.type)) err(w, "skill " + s.id + " bad type");
        (s.fx || []).forEach(x => { if (!FXIDS.includes(x)) err(w, "skill " + s.id + " unknown effect " + x); else if (s.type && !skillFx.effects[x].roles.includes(s.type)) err(w, "skill " + s.id + ": effect " + x + " does not suit a " + s.type + " skill"); });
        Object.keys(s.mods || {}).forEach(k => { if (!MODS.includes(k)) err(w, "skill " + s.id + " unknown mod " + k); });
      });
    }
    if (d.kind === "method") {
      if (!d.name || !d.desc || !d.sub || !paths.config.types[d.type]) err(w, "a method needs name, desc, sub and a valid type");
      if (!Number.isInteger(d.grade) || d.grade < 1 || d.grade > 6) err(w, "grade 1-6");
      if (!d.mods || !Object.keys(d.mods).length) err(w, "needs mods");
      Object.keys(d.mods || {}).forEach(k => { if (!MODS.includes(k)) err(w, "unknown mod " + k); });
      if (d.element !== undefined && !rootNames.includes(d.element)) err(w, "element must be a spiritual root");
      if (d.talent && !talents.talents.some(t => t.id === d.talent)) err(w, "unknown talent " + d.talent);
      if (d.price !== undefined && (d.grade > 3 || d.chosen)) err(w, "high-grade or reader-choosing methods cannot be sold");
      if (d.grade >= 5 && d.chosen === undefined) err(w, "grade 5 and 6 methods must define chosen");
      return;
    }
    if (!paths.ethos[d.ethos]) err(w, "unknown ethos " + d.ethos);
    if (!d.name || !d.desc || !d.trial || !d.trial.name) err(w, "needs name, desc and trial");
    if (!Number.isInteger(d.grade) || d.grade < 1 || d.grade > 6) err(w, "grade 1-6");
    Object.keys(d.mods || {}).forEach(k => { if (!MODS.includes(k)) err(w, "unknown mod " + k); });
    if (d.talent && !talents.talents.some(t => t.id === d.talent)) err(w, "unknown talent " + d.talent);
    if (d.kind === "base" && !(d.price > 0)) err(w, "base paths need a price");
    if (d.evolve) {
      if (!ids.has(d.evolve.to)) err(w, "evolve.to unknown");
      (d.evolve.needs || []).forEach(n => { if (!(d.skills || []).some(s => s.id === n)) err(w, "evolve needs unknown skill " + n); });
    }
    if (d.kind === "evolved" && !ids.has(d.from)) err(w, "from unknown");
    if (d.kind === "hybrid" && !(d.parents || []).every(x => ids.has(x))) err(w, "hybrid parents unknown");
  });
}

/* ---------- validate status effects ---------- */
if (!status || !Array.isArray(status.statuses) || !status.config) err("data/status.json", "must have config and statuses");
else {
  const sids = new Set(status.statuses.map(s => s.id)), MODS2 = ["power", "guard", "regen", "qiMult", "breakBonus", "luck", "intelligence", "meditation", "safety", "vitality"];
  status.statuses.forEach(s => {
    const w = "data/status.json " + s.id;
    if (![1, 2, 3].includes(s.sev)) err(w, "sev must be 1, 2 or 3");
    if (!s.name || !s.desc || !s.cure) err(w, "needs name, desc and cure");
    Object.keys(s.mods || {}).forEach(k => { if (!MODS2.includes(k)) err(w, "unknown mod " + k); });
    (s.cure.items || []).forEach(i => { if (!items.some(x => x.id === i)) err(w, "cure item " + i + " unknown"); });
    (s.cure.paths || []).forEach(i => { if (!paths.paths.some(x => x.id === i)) err(w, "cure path " + i + " unknown"); });
    (s.cure.services || []).forEach(i => { if (!status.config.services[i]) err(w, "unknown service " + i); });
    if (s.escalate && !sids.has(s.escalate.to)) err(w, "escalate.to unknown");
  });
  paths.paths.forEach(x => (x.resist || []).forEach(r => { if (!sids.has(r)) err("data/paths.json " + x.id, "resist unknown status " + r); }));
  talents.talents.forEach(x => (x.resist || []).forEach(r => { if (!sids.has(r)) err("data/talents.json " + x.id, "resist unknown status " + r); }));
  sects.forEach(sc => (sc.services || []).forEach(v => { if (!status.config.services[v]) err("data/sects.json " + sc.name, "unknown service " + v); }));
}

/* ---------- validate quests ---------- */
if (!quests || !Array.isArray(quests.quests)) err("data/quests.json", "must have a quests list");
else {
  const qw = "data/quests.json", seenQ = new Set();
  quests.quests.forEach(q => {
    const w = qw + " quest " + q.id;
    if (!q.id || seenQ.has(q.id)) err(w, "id missing or duplicated");
    seenQ.add(q.id);
    if (!q.name || !q.desc) err(w, "needs name and desc");
    if (!Number.isFinite(q.years) || q.years <= 0) err(w, "years must be positive");
    if (!Number.isFinite(q.weight) || q.weight <= 0) err(w, "weight must be positive");
    if (!(q.goal && q.goal.length) && !q.delta) err(w, "needs a goal or a delta");
    [...(q.if || []), ...(q.goal || [])].forEach(c => { const m = cond.validate(c, rootNames, items.map(i => i && i.id), [], sectNames); if (m) err(w, "condition '" + c + "': " + m); });
    Object.keys((q.reward && q.reward.effects && q.reward.effects.items) || {}).forEach(id => { if (!items.some(i => i && i.id === id)) err(w, "reward item '" + id + "' unknown"); });
    Object.keys(q.delta || {}).forEach(k => { if (!cond.NUM_NAMES.includes(k)) err(w, "delta '" + k + "' is not a numeric name"); });
    if (!q.reward || !q.reward.text) err(w, "needs reward.text");
  });
}

/* ---------- validate talents ---------- */
if (!talents || !Array.isArray(talents.talents)) err("data/talents.json", "must have a talents list");
else {
  const tw = "data/talents.json";
  const c = talents.config || {};
  if (!Array.isArray(c.count) || !c.count.length || !c.count.every(Number.isFinite)) err(tw, "config.count must be a list of chances for 0, 1, 2... talents");
  if (!Number.isFinite(c.heirInherit)) err(tw, "config.heirInherit must be a number");
  const seenT = new Set();
  talents.talents.forEach(t => {
    const w2 = tw + " talent \"" + (t && t.id) + "\"";
    checkUnknown(t, ["id", "name", "rarity", "weight", "desc", "mods", "flavor", "resist"], w2);
    if (!/^[a-z_]+$/.test(t.id || "") || seenT.has(t.id)) err(w2, "needs a unique lowercase id");
    seenT.add(t.id);
    if (!t.name || !t.desc) err(w2, "needs name and desc");
    if (!["common", "rare", "epic", "legendary"].includes(t.rarity)) err(w2, "rarity must be common, rare, epic or legendary");
    if (!(t.weight > 0)) err(w2, "weight must be above 0");
    if (!t.mods || typeof t.mods !== "object") err(w2, "needs mods"); else checkUnknown(t.mods, MOD_KEYS, w2 + " mods");
  });
}

/* ---------- validate the chronicle ---------- */
if (!chronicle || !Array.isArray(chronicle.templates) || !chronicle.pools || !chronicle.world || !chronicle.config) err("data/chronicle.json", "must have config, world, pools and templates");
else {
  const cids = new Set();
  chronicle.templates.forEach(t => {
    const w = "data/chronicle.json " + t.id;
    if (cids.has(t.id)) err(w, "duplicate id"); cids.add(t.id);
    if (typeof t.text !== "string" || !t.text) err(w, "needs text");
    if (!["world", "market", "sect", "relations", "life", "school"].includes(t.cat)) err(w, "cat must be world, market, sect, relations, school or life");
    (t.text.match(/\{[^}]+\}/g) || []).forEach(m => { const k = m.slice(1, -1); if (!(["ruler", "place", "sect", "othersect", "npc", "peer", "club", "principal", "academy"].includes(k) || (k.startsWith("pool:") && chronicle.pools[k.slice(5)]))) err(w, "unknown placeholder " + m); if (k === "npc" && !(t.when && t.when.rel)) err(w, "{npc} needs when.rel"); });
    Object.keys(t.when || {}).forEach(k => { if (!["mood", "harvest", "prices", "sect", "rel", "school", "club"].includes(k)) err(w, "unknown when key " + k); });
  });
  const h = chronicle.history, hw = "data/chronicle.json history";
  if (!h || !h.config || !Array.isArray(h.relations) || !h.sectHomes || typeof h.worldChangeText !== "string" || !h.milestones) err(hw, "needs config, relations, sectHomes, worldChangeText and milestones");
  else {
    for (const k of ["annualEventChance"]) if (!Number.isFinite(h.config[k]) || h.config[k] < 0 || h.config[k] > 1) err(hw, k + " must be between 0 and 1");
    for (const k of ["relationCooldown", "sectNotes", "minRankRecord"]) if (!Number.isInteger(h.config[k]) || h.config[k] < 0) err(hw, k + " must be a non-negative integer");
    if (!Number.isInteger(h.config.ledgerLimit) || h.config.ledgerLimit < 1) err(hw, "ledgerLimit must be a positive integer");
    const sectNames = (sects || []).map(s => s.name);
    sectNames.forEach(name => { if (!h.sectHomes[name] || !(chronicle.world.places || []).includes(h.sectHomes[name])) err(hw, "missing valid home place for sect " + name); });
    Object.keys(h.sectHomes).forEach(name => { if (!sectNames.includes(name)) err(hw, "unknown sect home " + name); });
    const eids = new Set();
    h.relations.forEach(e => {
      const ew = hw + " relation " + (e && e.id);
      if (!e || typeof e !== "object" || typeof e.id !== "string" || eids.has(e.id)) err(ew, "needs a unique id");
      else eids.add(e.id);
      if (!e || !["accord", "rivalry"].includes(e.status) || !Number.isFinite(e.weight) || e.weight <= 0 || typeof e.text !== "string" || !e.text || typeof e.cause !== "string" || !e.cause || typeof e.consequence !== "string" || !e.consequence) err(ew, "needs accord/rivalry status, positive weight, cause, consequence and text");
      (e && e.text.match(/\{[^}]+\}/g) || []).forEach(m => { if (!["left", "right", "site"].includes(m.slice(1, -1))) err(ew, "unknown placeholder " + m); });
    });
    const historyLines = [h.worldChangeText, h.milestones.join, h.milestones.promotion];
    if (!historyLines.every(x => typeof x === "string" && x)) err(hw, "worldChangeText and join/promotion milestone text are required");
    const allowed = new Set(["place", "changes", "ruler", "year", "actor", "generation", "sect", "site", "rank"]);
    historyLines.filter(x => typeof x === "string").forEach(line => (line.match(/\{[^}]+\}/g) || []).forEach(m => { if (!allowed.has(m.slice(1, -1))) err(hw, "unknown placeholder " + m); }));
  }
}

/* ---------- validate dungeons and strategies ---------- */
if (!dungeons || !Array.isArray(dungeons.dungeons) || !dungeons.config) err("data/dungeons.json", "must have config and dungeons");
else {
  const ids = new Set();
  dungeons.dungeons.forEach(d => {
    const w = "data/dungeons.json " + d.id;
    if (ids.has(d.id)) err(w, "duplicate id"); ids.add(d.id);
    if (!Array.isArray(d.floors) || d.floors.length !== 2 || d.floors[0] < 2 || d.floors[0] > d.floors[1]) err(w, "floors must be [min, max] with min 2 or more");
    (d.boss || []).forEach(i => { if (!(enemies || []).some(e => e.id === i)) err(w, "unknown boss " + i); });
    if (!d.boss || !d.boss.length) err(w, "needs a boss list");
    if (!d.enemy || !(enemies || []).some(e => e.kind === d.enemy.kind)) err(w, "enemy.kind has no enemies");
    (d.items || []).forEach(i => { if (!items.some(x => x.id === i)) err(w, "unknown loot item " + i); });
    ["fight", "trap", "treasure", "shrine"].forEach(k => { if (!d.text || !Array.isArray(d.text[k]) || !d.text[k].length) err(w, "text." + k + " must be a list of lines"); });
    if (d.status && !status.statuses.some(s => s.id === d.status)) err(w, "unknown status " + d.status);
    if (!d.clear || typeof d.clear !== "object") err(w, "needs clear effects");
  });
  if (!dungeons.dungeons.some(d => d.world)) err("data/dungeons.json", "needs at least one world (gate)");
}
if (!strategies || !Array.isArray(strategies.strategies) || !strategies.config) err("data/strategies.json", "must have config and strategies");
else {
  const SK = ["dmg", "guard", "crit", "regen", "heal", "foeDmg", "foeEn", "flee", "dodge"], sids = new Set();
  strategies.strategies.forEach(d => {
    const w = "data/strategies.json " + d.id;
    if (sids.has(d.id)) err(w, "duplicate id"); sids.add(d.id);
    if (!d.name || !d.source || !["Chinese", "European"].includes(d.culture)) err(w, "needs name, source and culture (Chinese or European)");
    Object.keys(d.mods || {}).forEach(k => { if (!SK.includes(k) || !Number.isFinite(d.mods[k])) err(w, "bad mod " + k); });
    Object.keys(d.when || {}).forEach(k => { if (!["turnMax", "turnMin", "hpBelow", "foeStronger", "foeHpBelow"].includes(k)) err(w, "bad condition " + k); });
  });
}

/* ---------- validate activities ---------- */
if (!activities || typeof activities !== "object") err("data/activities.json", "must be an object");
else {
  const aw = "data/activities.json";
  if (!activities.config || !Number.isInteger(activities.config.perYear) || activities.config.perYear < 1) err(aw, "config.perYear must be a whole number of at least 1");
  if (!Array.isArray(activities.groups) || !activities.groups.length) err(aw, "groups must be a list of group names");
  const seen = new Set();
  (activities.activities || []).forEach(a => {
    const w = aw + " activity \"" + (a && a.id) + "\"";
    checkUnknown(a, ["id", "group", "label", "desc", "if", "gold", "item", "merit", "style", "outcomes"], w);
    checkStyle(a.style, w);
    if (!/^[a-z_]+$/.test(a.id || "") || seen.has(a.id)) err(w, "needs a unique lowercase id");
    seen.add(a.id);
    if (!(activities.groups || []).includes(a.group)) err(w, "group must be one of: " + (activities.groups || []).join(", "));
    if (!a.label || !a.desc) err(w, "needs a label and a desc");
    if (a.gold !== undefined && !(Number.isInteger(a.gold) && a.gold > 0)) err(w, "gold must be a positive whole number");
    if (a.item !== undefined && !itemIds.includes(a.item)) err(w, "unknown item \"" + a.item + "\"");
    checkConds(a.if, w);
    if (!Array.isArray(a.outcomes) || !a.outcomes.length) err(w, "needs outcomes"); else checkOutcomes(a.outcomes, w);
  });
}

/* ---------- validate people ---------- */
if (!people || typeof people !== "object") err("data/people.json", "must be an object");
else {
  const pw = "data/people.json";
  const c = people.config || {};
  for (const k of ["actionsPerYear", "driftYears", "npcGrowth"]) if (!Number.isFinite(c[k])) err(pw, "config." + k + " must be a number");
  if (!Array.isArray(c.parentBond) || c.parentBond.length !== 2) err(pw, "config.parentBond must be [min, max]");
  if (!Array.isArray(c.siblingWeights) || !c.siblingWeights.length) err(pw, "config.siblingWeights must be a list of weights for 0, 1, 2... siblings");
  if (!c.maxPerRel || typeof c.maxPerRel !== "object") err(pw, "config.maxPerRel must map relations to limits");
  const nm = people.names || {};
  for (const k of ["male", "female", "family"]) if (!Array.isArray(nm[k]) || !nm[k].length) err(pw, "names." + k + " must be a non-empty list");
  if (!Array.isArray(people.traits) || !people.traits.every(t => /^[a-z_]+$/.test(t))) err(pw, "traits must be a list of lowercase words (letters and underscores)");
  const petIds = new Set();
  (people.pets || []).forEach(x => {
    const w2 = pw + " pet \"" + (x && x.id) + "\"";
    if (!x.id || petIds.has(x.id)) err(w2, "needs a unique id");
    petIds.add(x.id);
    if (!x.name || !Array.isArray(x.names) || !x.names.length) err(w2, "needs name and names");
    if (!Array.isArray(x.lifespan) || x.lifespan.length !== 2) err(w2, "lifespan must be [min, max]");
    if (!x.mods || typeof x.mods !== "object") err(w2, "needs mods"); else checkUnknown(x.mods, MOD_KEYS, w2 + " mods");
  });
  if (!petIds.size) err(pw, "needs at least one pet");
  const rel = people.relations || {};
  for (const need of ["father", "mother", "sibling", "partner", "child", "friend", "rival", "mentor", "pet"]) if (!rel[need]) err(pw, "relations." + need + " is missing");
  for (const r of Object.keys(rel)) {
    const rw = pw + " relation \"" + r + "\"";
    if (!rel[r].label || !["Family", "Friends", "Rivals", "Mentors", "Pets", "Sect"].includes(rel[r].group)) err(rw, "needs a label and a group (Family, Friends, Rivals, Mentors or Pets)");
    const ids = new Set();
    (rel[r].actions || []).forEach(a => {
      const aw = rw + " action \"" + (a && a.id) + "\"";
      checkUnknown(a, ["id", "label", "desc", "if", "gold", "item", "style", "outcomes"], aw);
      checkStyle(a.style, aw);
      if (!/^[a-z_]+$/.test(a.id || "") || ids.has(a.id)) err(aw, "needs a unique lowercase id");
      ids.add(a.id);
      if (!a.label) err(aw, "needs a label");
      if (a.gold !== undefined && !(Number.isInteger(a.gold) && a.gold > 0)) err(aw, "gold must be a positive whole number");
      if (a.item !== undefined && !itemIds.includes(a.item)) err(aw, "unknown item \"" + a.item + "\"");
      checkConds(a.if, aw);
      if (!Array.isArray(a.outcomes) || !a.outcomes.length) err(aw, "needs outcomes"); else checkOutcomes(a.outcomes, aw);
    });
  }
}

/* ---------- validate enemies ---------- */
if (!Array.isArray(enemies)) err("data/enemies.json", "must be an array");
else {
  const eids = new Set();
  enemies.forEach(en => {
    const w = "enemy \"" + (en && en.id) + "\" (data/enemies.json)";
    if (!en || typeof en.id !== "string" || !en.id) { err(w, "needs an id"); return; }
    if (eids.has(en.id)) err(w, "duplicate id");
    eids.add(en.id);
    checkUnknown(en, ["id", "name", "kind", "realm", "hp", "dmg", "power", "guard", "methods", "moves", "loot", "intro"], w);
    if (typeof en.name !== "string") err(w, "needs a name");
    if (typeof en.kind !== "string") err(w, "needs a kind (beast, human, spirit, construct...)");
    if (!Number.isInteger(en.realm) || en.realm < 0 || en.realm >= realms.length) err(w, "realm must be 0 to " + (realms.length - 1));
    ["hp", "dmg"].forEach(k => { if (en[k] !== undefined && !(en[k] > 0 && en[k] <= 5)) err(w, k + " must be a multiplier above 0 and at most 5"); });
    if (en.guard !== undefined && !(en.guard >= 0 && en.guard <= 0.6)) err(w, "guard must be 0 to 0.6");
    if (en.power !== undefined && !(en.power >= 0)) err(w, "power must be 0 or more");
    (en.methods || []).forEach(id => { if (!techIds.includes(id)) err(w, "unknown method \"" + id + "\""); });
    (en.moves || []).forEach(m => {
      if (typeof m.name !== "string") err(w, "every move needs a name");
      checkUnknown(m, ["name", "kind", "mult", "cost", "crit", "stun", "pierce", "heal", "buff", "curse", "guard", "dodge", "shield", "en"], w + " move " + m.name);
      if (m.kind !== undefined && !["attack", "guard", "heal", "buff", "focus"].includes(m.kind)) err(w, "move kind must be attack, guard, heal, buff or focus");
    });
    if (!(en.methods || []).length && !(en.moves || []).length) err(w, "needs methods or moves");
    if (en.loot) checkEffects(en.loot, w + " loot");
  });
}
const nb = balance && balance.battle;
if (!nb) err("data/balance.json", "needs a \"battle\" section");
else ["hpBase", "hpPerRealm", "healthFloor", "energyBase", "energyPerRealm", "energyInt", "energyRegen", "realmScale", "strike", "strikeEnergy", "defendReduce", "defendEnergy", "foeMastery", "fleeBase", "fleeLuck", "fleePerRealmGap", "turnLimit", "loseHealth", "powerCap", "powerDiv", "guardCap", "guardShare", "woundShare"]
  .forEach(k => { if (!Number.isFinite(nb[k])) err("data/balance.json battle", k + " must be a number"); });

/* ---------- validate achievements ---------- */
if (!Array.isArray(achievements)) err("data/achievements.json", "must be an array");
else {
  const aids = achievements.map(a => a && a.id);
  achievements.forEach(a => {
    const w = "achievement \"" + (a && a.id) + "\" (data/achievements.json)";
    checkUnknown(a, ["id", "cat", "name", "desc", "if", "reward", "hidden"], w);
    if (typeof a.id !== "string" || !/^[a-z0-9_]+$/.test(a.id)) err(w, "\"id\" must be lowercase letters/numbers/underscores");
    if (aids.indexOf(a.id) !== aids.lastIndexOf(a.id)) err(w, "duplicate id");
    for (const k of ["cat", "name", "desc"]) if (typeof a[k] !== "string" || !a[k]) err(w, "needs \"" + k + "\"");
    if (!Array.isArray(a.if) || !a.if.length) err(w, "\"if\" must be a non-empty list of conditions");
    else a.if.forEach(c => {
      const m = cond.validate(c, rootNames, items.map(i => i && i.id), [], sectNames);
      if (m) err(w, m);
      const flag = cond.referencedFlag(c);
      if (flag) flagRefs.push({ flag, where: w });
    });
    if (a.reward !== undefined && !(Number.isFinite(a.reward) && a.reward >= 0)) err(w, "\"reward\" (karma) must be 0 or more");
    if (a.hidden !== undefined && typeof a.hidden !== "boolean") err(w, "\"hidden\" must be true or false");
  });
}

/* ---------- validate the karma tree ---------- */
{
  const w0 = "data/karma.json", BRANCHES = ["trunk", "good", "evil", "neutral"];
  const START = ["gold", "intelligence", "luck", "looks", "body", "mind", "health", "lifespan", "karma", "heavenly"];
  if (!karma || !Array.isArray(karma.nodes) || !karma.nodes.length) err(w0, "needs a \"nodes\" array");
  else {
    if (!karma.bands || !(karma.bands.evil < karma.bands.good) || !Number.isFinite(karma.bands.evil)) err(w0, "\"bands\" needs numbers with evil lower than good");
    if (!(karma.respecKeep >= 0 && karma.respecKeep <= 1)) err(w0, "\"respecKeep\" must be between 0 and 1");
    const ids = karma.nodes.map(n => n && n.id);
    karma.nodes.forEach(n => {
      const w = "karma node \"" + (n && n.id) + "\" (data/karma.json)";
      checkUnknown(n, ["id", "branch", "tier", "name", "desc", "cost", "requires", "excludes", "mods", "always", "start", "flow"], w);
      if (typeof n.id !== "string" || !/^[a-z0-9_]+$/.test(n.id)) err(w, "\"id\" must be lowercase letters/numbers/underscores");
      if (ids.indexOf(n.id) !== ids.lastIndexOf(n.id)) err(w, "duplicate id");
      if (!BRANCHES.includes(n.branch)) err(w, "\"branch\" must be one of " + BRANCHES.join(", "));
      if (![0, 1, 2, 3].includes(n.tier)) err(w, "\"tier\" must be 0, 1, 2 or 3");
      if (typeof n.name !== "string" || !n.name) err(w, "needs a \"name\"");
      if (typeof n.desc !== "string" || !n.desc) err(w, "needs a \"desc\"");
      if (!Number.isFinite(n.cost) || n.cost < 1) err(w, "\"cost\" must be a positive number");
      for (const k of ["requires", "excludes"]) if (n[k] !== undefined && (!Array.isArray(n[k]) || !n[k].every(r => ids.includes(r) && r !== n.id))) err(w, "\"" + k + "\" must list other node ids");
      for (const k of ["mods", "always"]) if (n[k] !== undefined) {
        if (!n[k] || typeof n[k] !== "object") { err(w, k + " must be an object"); continue; }
        checkUnknown(n[k], MOD_KEYS, w + " " + k);
        for (const m of Object.keys(n[k])) if (typeof n[k][m] !== "number") err(w, k + "." + m + " must be a number");
      }
      if (n.mods && n.branch === "trunk") err(w, "trunk nodes apply always: put bonuses in \"always\" or \"start\", not \"mods\"");
      if (n.start !== undefined) {
        checkUnknown(n.start, START, w + " start");
        for (const k of Object.keys(n.start)) if (typeof n.start[k] !== "number") err(w, "start." + k + " must be a number");
      }
      if (n.flow !== undefined) {
        checkUnknown(n.flow, ["gain", "loss"], w + " flow");
        for (const k of Object.keys(n.flow)) if (!(n.flow[k] >= 0)) err(w, "flow." + k + " must be 0 or more");
      }
    });
    if (!karma.tierTargets || !["0", "1", "2", "3"].every(t => typeof karma.tierTargets[t] === "string" && karma.tierTargets[t])) err(w0, "needs a target description for tiers 0-3");
    if (!Array.isArray(karma.trials)) err(w0, "needs a \"trials\" array");
    else {
      const trialIds = new Set();
      karma.trials.forEach(t => {
        const w = "karma trial \"" + (t && t.id) + "\" (data/karma.json)";
        checkUnknown(t, ["id", "name", "desc", "cost", "mods"], w);
        if (typeof t.id !== "string" || !/^[a-z0-9_]+$/.test(t.id) || trialIds.has(t.id)) err(w, "needs a unique lowercase id");
        trialIds.add(t.id);
        if (!t.name || !t.desc) err(w, "needs a name and desc");
        if (!(Number.isFinite(t.cost) && t.cost > 0)) err(w, "cost must be positive");
        if (!t.mods || !Object.keys(t.mods).length) err(w, "needs non-empty mods");
        else {
          checkUnknown(t.mods, MOD_KEYS, w + " mods");
          for (const k of Object.keys(t.mods)) if (!Number.isFinite(t.mods[k])) err(w, "mods." + k + " must be a number");
        }
      });
    }
  }
}

/* ---------- validate sects and missions ---------- */
const RISKS = ["low", "medium", "high"];
if (!Array.isArray(sects) || !sects.length) err("data/sects.json", "must be a non-empty array");
else sects.forEach(sc => {
  const w = "sect \"" + (sc && sc.name) + "\" (data/sects.json)";
  checkUnknown(sc, ["name", "alignment", "desc", "ranks", "services", "style"], w);
  checkStyle(sc.style, w);
  if (typeof sc.name !== "string" || !sc.name || !/^[A-Za-z0-9 ]+$/.test(sc.name)) err(w, "\"name\" must use only letters, numbers and spaces (it is used in conditions)");
  if (sectNames.indexOf(sc.name) !== sectNames.lastIndexOf(sc.name)) err(w, "duplicate name");
  if (typeof sc.desc !== "string" || !sc.desc) err(w, "needs a \"desc\"");
  if (!["righteous", "demonic", "neutral"].includes(sc.alignment)) err(w, "\"alignment\" must be righteous, demonic or neutral");
  if (!Array.isArray(sc.ranks) || sc.ranks.length < 2) return err(w, "needs at least 2 ranks");
  sc.ranks.forEach((r, i) => {
    const rw = w + " rank " + (i + 1);
    checkUnknown(r, ["name", "merit", "minRealm", "stipend", "mods", "reward"], rw);
    if (typeof r.name !== "string" || !r.name) err(rw, "needs a \"name\"");
    if (!Number.isFinite(r.merit) || r.merit < 0) err(rw, "\"merit\" must be a number of 0 or more");
    else if (i === 0 && r.merit !== 0) err(rw, "the first rank must need 0 merit");
    else if (i > 0 && r.merit <= sc.ranks[i - 1].merit) err(rw, "merit must be higher than the previous rank");
    if (!Number.isInteger(r.minRealm) || r.minRealm < 0 || r.minRealm >= realms.length) err(rw, "\"minRealm\" must be a valid realm index");
    else if (i > 0 && r.minRealm < sc.ranks[i - 1].minRealm) err(rw, "minRealm must not go down as ranks rise");
    if (!Number.isFinite(r.stipend) || r.stipend < 0) err(rw, "\"stipend\" (gold a year) must be 0 or more");
    if (!r.mods || typeof r.mods !== "object") err(rw, "needs \"mods\" (use {} for none)");
    else {
      checkUnknown(r.mods, MOD_KEYS, rw + " mods");
      for (const k of Object.keys(r.mods)) if (typeof r.mods[k] !== "number") err(rw, "mods." + k + " must be a number");
    }
    if (r.reward !== undefined) {
      checkUnknown(r.reward, ["text", "effects"], rw + " reward");
      if (typeof r.reward.text !== "string" || !r.reward.text) err(rw, "reward needs \"text\"");
      checkEffects(r.reward.effects, rw + " reward");
    } else if (i > 0) err(rw, "ranks after the first need a \"reward\"");
  });
});

const missionIds = new Set();
if (!Array.isArray(missions)) err("data/missions.json", "must be an array");
else missions.forEach(m => {
  const w = "mission \"" + (m && m.id) + "\" (data/missions.json)";
  checkUnknown(m, ["id", "name", "desc", "risk", "sects", "minRank", "minRealm", "if", "weight", "outcomes", "event", "long"], w);
  if (typeof m.id !== "string" || !/^[a-z0-9_]+$/.test(m.id)) err(w, "\"id\" must be lowercase letters/numbers/underscores");
  else if (missionIds.has(m.id)) err(w, "duplicate id");
  missionIds.add(m.id);
  if (typeof m.name !== "string" || !m.name) err(w, "needs a \"name\"");
  if (typeof m.desc !== "string" || !m.desc) err(w, "needs a \"desc\"");
  if (!RISKS.includes(m.risk)) err(w, "\"risk\" must be one of " + RISKS.join(", "));
  if (m.sects !== undefined && (!Array.isArray(m.sects) || !m.sects.length || !m.sects.every(n => sectNames.includes(n)))) err(w, "\"sects\" must list sect names from data/sects.json");
  for (const k of ["minRank", "minRealm", "weight"]) if (m[k] !== undefined && typeof m[k] !== "number") err(w, "\"" + k + "\" must be a number");
  checkConds(m.if, w);
  if (m.event !== undefined) {
    const me = events.find(e => e && e.id === m.event);
    if (!me) err(w, "event \"" + m.event + "\" does not exist (see data/events/missions.json)");
    else if (!me.mission) err(w, "event \"" + m.event + "\" must have \"mission\": true so it is not drawn as a random event");
  } else if (!Array.isArray(m.outcomes) || !m.outcomes.length) err(w, "needs at least one outcome (or an \"event\" to run)");
  else checkOutcomes(m.outcomes, w);
});
/* every sect needs missions it can be offered at every rank */
if (Array.isArray(sects) && Array.isArray(missions)) for (const sc of sects) {
  if (!Array.isArray(sc.ranks)) continue;
  sc.ranks.forEach((r, i) => {
    const n = missions.filter(m => (!m.sects || m.sects.includes(sc.name)) && (m.minRank || 0) <= i && (m.minRealm || 0) <= Math.max(r.minRealm, 0)).length;
    if (n < 2) err("data/missions.json", "sect \"" + sc.name + "\" has fewer than 2 missions available at rank " + (i + 1) + " (add more missions)");
  });
}
{
  const bf = balance.family, w = "data/balance.json family";
  if (!bf || typeof bf !== "object") err("data/balance.json", "needs a \"family\" section");
  else {
    for (const k of ["startBond", "mortalLifespanMin", "mortalLifespanMax", "cultivatorLifespan", "maxChildren", "bondPerk", "perkLuck", "perkQi"]) if (!Number.isFinite(bf[k])) err(w, "\"" + k + "\" must be a number");
    if (bf.mortalLifespanMin > bf.mortalLifespanMax) err(w, "mortalLifespanMin is greater than mortalLifespanMax");
    for (const k of ["goldShare", "goldCap", "intelligencePerTalent", "luckPerTalent"]) if (!bf.heir || !Number.isFinite(bf.heir[k])) err(w, "heir." + k + " must be a number");
  }
}
{
  const bs = balance.sect, w = "data/balance.json sect";
  if (!bs || typeof bs !== "object") err("data/balance.json", "needs a \"sect\" section");
  else {
    if (!Number.isInteger(bs.boardSize) || bs.boardSize < 1) err(w, "\"boardSize\" must be a whole number of 1 or more");
    for (const k of ["base", "intelligence", "power", "luck"]) if (!bs.trial || !Number.isFinite(bs.trial[k])) err(w, "trial." + k + " must be a number");
    for (const k of ["failHealthMin", "failHealthMax", "failMeritLoss"]) if (!Number.isFinite(bs[k])) err(w, "\"" + k + "\" must be a number");
    if (bs.failHealthMin > bs.failHealthMax) err(w, "failHealthMin is greater than failHealthMax");
  }
}

/* Semantic event lint: reachability, contradictions, and scoped flag use. */
{
  const result = eventLint.lintEvents({ events, fileOf: eventFileOf, missions,
    poolWeights: balance.storylets && balance.storylets.poolWeights || {}, parse: cond.parse,
    knownReads: flagRefs });
  semanticWarnings.push(...result.warnings);
}
/* Keep reference validation across every data section using the shared condition checker. */
for (const { flag, where } of flagRefs) {
  const seenOf = (flag.startsWith("seen_") && seenIds.has(flag.slice(5))) || ["hunted", "married", "declinedOffers", "valedictorian", "clubFounder", "imperialScholar", "merchantGuild", "sectPrepGrad", "giantslayer"].includes(flag);
  if (!setFlags.has(flag) && !seenOf) err(where, "flag \"" + flag + "\" is checked but never set by any outcome (typo?)");
}

if (!school || !Array.isArray(school.clubs) || !Array.isArray(school.tracks) || !Array.isArray(school.lessons)) err("data/school.json", "needs clubs, tracks, and lessons");
if (!characters || !Array.isArray(characters.categories) || !Array.isArray(characters.characters)) err("data/characters.json", "needs categories and characters arrays");
else {
  const chIds = new Set(), pIds = new Set((paths.paths || []).map(x => x.id));
  const LOOK_KEYS = ["hair", "hairStyle", "skin", "robe", "trim", "weapon", "helm", "wings", "horns", "cloak", "mask", "motif", "collar", "aura"];
  const LOOK_HEX = ["hair", "skin", "robe", "trim", "cloak", "aura"];
  const LOOK_ENUMS = {
    hairStyle: ["long", "short", "topknot", "bun", "twin", "wild", "braid"],
    weapon: ["iron_sword", "spirit_blade", "cold_iron_saber", "thunderwood_sword", "void_splitter", "heavenpiercer", "ironbark_staff", "twin_jade_daggers", "wolf_fang_spear", "fan", "orb", "blood_staff", "halberd", "fists", "swords_halo"],
    helm: ["none", "iron_cap", "jade_circlet", "storm_crown", "dragon_helm", "sage_crown", "emperor", "veil", "hood", "mask"],
    wings: ["none", "seraph", "dragon", "shadow"],
    horns: ["none", "dragon", "demon"],
    mask: ["none", "theater", "half", "cloth"],
    motif: ["none", "dragon", "shroud", "fur", "shadowfire", "tactical", "lotus", "cloud"],
    collar: ["none", "high", "pelt"]
  };
  characters.characters.forEach((c, idx) => {
    const cw = "data/characters.json[" + idx + "] (" + (c.id || "?") + ")";
    if (!c.id || chIds.has(c.id)) err(cw, "unique id required"); chIds.add(c.id);
    if (!c.name) err(cw, "needs name");
    if (c.category && !characters.categories.includes(c.category)) err(cw, "unknown category " + c.category);
    if (c.sect && !sectNames.includes(c.sect)) err(cw, "unknown sect " + c.sect);
    if (c.realm !== undefined && (c.realm < 0 || c.realm >= realms.length)) err(cw, "realm out of range");
    (c.methods || []).forEach(m => { if (!pIds.has(m)) err(cw, "unknown manual id " + m); });
    if (c.look !== undefined) {
      if (!c.look || typeof c.look !== "object" || Array.isArray(c.look)) err(cw, "look must be an object");
      else {
        checkUnknown(c.look, LOOK_KEYS, cw + ".look");
        LOOK_HEX.forEach(k => { if (c.look[k] !== undefined && (typeof c.look[k] !== "string" || !/^#[0-9a-fA-F]{6}$/.test(c.look[k]))) err(cw, "look." + k + " must be #RRGGBB hex"); });
        Object.keys(LOOK_ENUMS).forEach(k => { if (c.look[k] !== undefined && !LOOK_ENUMS[k].includes(c.look[k])) err(cw, "look." + k + " unknown value \"" + c.look[k] + "\""); });
      }
    }
  });
}

/* ---------- validate lifestyles ---------- */
if (!lifestyles || !Array.isArray(lifestyles.tags) || !Array.isArray(lifestyles.tiers) || !Array.isArray(lifestyles.lifestyles)) {
  err("data/lifestyles.json", "must have tags, tiers and lifestyles arrays");
} else {
  const lw = "data/lifestyles.json";
  if (lifestyles.tags.length !== 20 || new Set(lifestyles.tags).size !== 20) err(lw, "tags must list exactly 20 unique tag names");
  lifestyles.tags.forEach(t => { if (typeof t !== "string" || !/^[a-z_]+$/.test(t)) err(lw, "bad tag \"" + t + "\""); });
  if (lifestyles.tiers.length !== 4) err(lw, "tiers must list 4 names (Unformed, Leaning, Committed, Devoted)");
  const lsMap = {};
  lifestyles.lifestyles.forEach((l, idx) => {
    const w = lw + "[" + idx + "] (" + (l && l.id) + ")";
    if (!l || typeof l.id !== "string" || !/^[a-z_]+$/.test(l.id)) { err(w, "needs lowercase id"); return; }
    if (lsMap[l.id]) err(w, "duplicate lifestyle id");
    lsMap[l.id] = l;
    if (!l.name || !l.tagline || !l.icon) err(w, "needs name, tagline and icon");
    if (!Number.isFinite(l.defianceMult) || l.defianceMult < 1 || l.defianceMult > 3) err(w, "defianceMult must be between 1 and 3");
    if (!l.affinity || typeof l.affinity !== "object" || !Object.keys(l.affinity).length) err(w, "needs affinity map");
    else {
      for (const k of Object.keys(l.affinity)) {
        if (!lifestyles.tags.includes(k)) err(w, "affinity has unknown tag \"" + k + "\"");
        else if (!Number.isFinite(l.affinity[k]) || l.affinity[k] < -2 || l.affinity[k] > 2) err(w, "affinity." + k + " must be numeric -2..+2");
      }
    }
    if (!Array.isArray(l.opposed)) err(w, "opposed must be an array");
    const fxIds = Object.keys((skillFx && skillFx.effects) || {});
    for (const tk of ["1", "2", "3"]) {
      const pk = l.perks && l.perks[tk];
      if (!pk) continue;
      if (pk.mods) checkUnknown(pk.mods, MOD_KEYS, w + ".perks." + tk + ".mods");
      if (pk.riders) pk.riders.forEach(r => { if (!fxIds.includes(r)) err(w, "perks." + tk + " unknown rider \"" + r + "\""); });
    }
  });
  // Enforce opposed list validity and strict symmetry
  lifestyles.lifestyles.forEach(l => {
    if (!l || !l.id || !Array.isArray(l.opposed)) return;
    l.opposed.forEach(oid => {
      if (oid === l.id) err(lw + " " + l.id, "cannot oppose self");
      else if (!lsMap[oid]) err(lw + " " + l.id, "opposed unknown lifestyle \"" + oid + "\"");
      else if (!Array.isArray(lsMap[oid].opposed) || !lsMap[oid].opposed.includes(l.id)) {
        err(lw + " " + l.id, "opposed symmetry violation: \"" + l.id + "\" opposes \"" + oid + "\" but \"" + oid + "\" does not oppose \"" + l.id + "\"");
      }
    });
  });
}

done();

function done() {
  if (errors.length) {
    console.error("\n✖ Data has " + errors.length + " problem" + (errors.length > 1 ? "s" : "") + ":\n");
    errors.forEach(e => console.error("  - " + e));
    console.error("\nbundle.js was NOT updated.");
    process.exit(1);
  }
  if (semanticWarnings.length) {
    console.warn("⚠ Event semantic lint (" + semanticWarnings.length + " warning" + (semanticWarnings.length === 1 ? "" : "s") + "):");
    semanticWarnings.slice(0, 20).forEach(message => console.warn("  - " + message));
    if (semanticWarnings.length > 20) console.warn("  - ... and " + (semanticWarnings.length - 20) + " more");
  }
  // Style tag coverage lint (non-fatal warnings only)
  const moralFx = fx => fx && (fx.karma !== undefined || fx.die || (fx.npc && fx.npc.die) || (fx.battle && fx.battle.lethal));
  const moralTxt = s => /\b(kill|slay|execute|murder|steal|rob|plunder|extort|betray|backstab|sell out|spare|mercy|forgive)\b/i.test(String(s || ""));
  let totalChoices = 0, taggedChoices = 0, moralNeed = 0, moralTagged = 0;
  const lintMissing = [];
  events.forEach(ev => (ev && ev.choices || []).forEach((c, idx) => {
    totalChoices++;
    if (c.style && ((Array.isArray(c.style) && c.style.length) || (!Array.isArray(c.style) && Object.keys(c.style).length))) taggedChoices++;
    const need = moralTxt(c.label) || (c.outcomes || []).some(o => moralFx(o.effects) || moralFx(o.npc ? { npc: o.npc } : null));
    if (need) {
      moralNeed++;
      if (c.style && ((Array.isArray(c.style) && c.style.length) || Object.keys(c.style).length)) moralTagged++;
      else lintMissing.push((ev.id || "?") + "#" + (idx + 1) + " (\"" + c.label + "\")");
    }
  }));
  if (lintMissing.length) {
    console.warn("⚠ Style lint (" + lintMissing.length + " moral/karma choice" + (lintMissing.length > 1 ? "s" : "") + " untagged): " + lintMissing.slice(0, 8).join(", ") + (lintMissing.length > 8 ? ", ..." : ""));
  }
  const covPct = moralNeed ? ((moralTagged / moralNeed) * 100).toFixed(1) : "100.0";
  console.log("ℹ Style tag coverage: " + taggedChoices + "/" + totalChoices + " choices tagged; " + moralTagged + "/" + moralNeed + " (" + covPct + "%) karma/kill/steal/betray/spare choices tagged.");

  const data = { realms, roots, flavor, balance, items, sects, missions, karma, achievements, enemies, people, activities, talents, paths, status, quests, events, dungeons, strategies, chronicle, skillfx: skillFx, school, characters, lifestyles };
  const out = "/* AUTO-GENERATED by tools/build.js from the files in data/. Do not edit by hand. */\n" +
    "globalThis.Game = globalThis.Game || {};\nGame.data = " + JSON.stringify(data) + ";\n";
  fs.writeFileSync(path.join(ROOT, "data/bundle.js"), out);
  console.log("✔ Built data/bundle.js: " + events.length + " events from " + eventFiles.length + " files, " + items.length + " items, " + sects.length + " sects, " + missions.length + " missions, " + realms.length + " realms, " + roots.length + " roots, " + paths.paths.length + " paths.");
}
