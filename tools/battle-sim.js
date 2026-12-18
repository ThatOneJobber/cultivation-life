#!/usr/bin/env node
/* Balance helper for battles: pits a standard character against every enemy many times.
   Usage:  node tools/battle-sim.js [--n=300] [--seed=1] [--health=80] [--kit=none|basic|good] [--enemy=wolf] [--lifestyle=id] [--tier=3]
   "kit" is the character's gear: none (no arts), basic (two Yellow arts), good (two Mystic/Earth arts + a weapon). */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find(x => x.startsWith("--" + k + "=")); return a ? a.split("=")[1] : d; };
const N = parseInt(opt("n", "300"), 10), seed = parseInt(opt("seed", "1"), 10), kit = opt("kit", "basic"), health = parseInt(opt("health", "80"), 10), only = opt("enemy", null);
const lsId = opt("lifestyle", null), lsTier = Math.max(0, Math.min(3, parseInt(opt("tier", lsId ? "3" : "0"), 10)));
const ctx = vm.createContext({ console, Math });
vm.runInContext("globalThis.Game = {}", ctx);
for (const f of ["data/bundle.js", "js/util.js", "js/items.js", "js/sects.js", "js/family.js", "js/characters.js", "js/people.js", "js/chronicle.js", "js/activities.js", "js/talents.js", "js/paths.js", "js/status.js", "js/strategies.js", "js/raids.js", "js/quests.js", "js/tournament.js", "js/school.js", "js/karma.js", "js/achievements.js", "js/stats.js", "js/lifestyles.js", "js/soularts.js", "js/conditions.js", "js/state.js", "js/engine.js", "js/battle.js"])
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const G = ctx.Game, U = G.util, S = G.state;
let a = seed >>> 0;
U.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const KITS = { none: [], basic: ["three_foot_sword", "iron_body"], good: ["blazing_palm", "stone_mountain_stance", "verdant_life_art"] };
function fresh(realm) {
  S.newLife();
  const p = S.p;
  p.paths = []; p.realm = realm; p.age = 30; p.alive = true; p.stats.intelligence = 50; p.stats.luck = 40;
  // Arts follow the realm: a character of realm r is assumed to hold arts around grade 1 + 0.65 r
  // ("good" kit) or one grade lower ("basic" kit): an attack art, a defense art and a healing art.
  if (kit !== "none") {
    const g = Math.max(1, Math.min(6, 1 + Math.floor(realm * 0.65) - (kit === "basic" ? 1 : 0)));
    ["attack", "defense", "vitality"].forEach(type => {
      const pool = G.paths.methods().filter(d => d.type === type && d.grade <= g).sort((x, y) => y.grade - x.grade);
      if (pool.length) { const e = { id: pool[0].id, origin: pool[0].id, years: 20, tier: Math.min(9, 2 + Math.floor(realm * 0.8)), picks: [], pending: [] }; p.paths.push(e); G.paths.settle(p, e); }
    });
  }
  if (lsId && G.lifestyles && G.lifestyles.def(lsId) && lsTier > 0) {
    G.data.balance.lifestyle.enabled = true;
    const th = (G.data.balance.lifestyle.thresholds && G.data.balance.lifestyle.thresholds[lsTier]) || [0, 14, 26, 44][lsTier];
    p.lifestyle = { lean: { [lsId]: th }, main: lsId, tier: lsTier, shifts: [], defCount: 0, lastAge: 30, firstAge: {} };
    if (lsId === "merchant_prince") p.gold = Math.max(p.gold || 0, 500 + realm * 400);
  }
  p.stats.health = Math.round(G.stats.maxHearts(p) * health / 100);
  return p;
}
console.log("kit=" + kit + " health=" + health + " fights per enemy=" + N + (lsId ? " lifestyle=" + lsId + " tier=" + lsTier : ""));
console.log("enemy".padEnd(22) + "realm  win%  lose%  flee%  avg rounds");
let totW = 0, totN = 0;
for (const e of G.data.enemies) {
  if (only && e.id !== only) continue;
  const r = { win: 0, lose: 0, flee: 0, rounds: 0 };
  for (let i = 0; i < N; i++) {
    const p = fresh(e.realm);
    p.stats.health = Math.round(G.stats.maxHearts(p) * health / 100);
    G.battle.start(p, { enemy: e.id, lethal: false });
    const b = p.battle;
    G.battle.auto(p);
    const res = (p.losses || 0) ? "lose" : (p.wins || 0) ? "win" : "flee";
    r[res]++; r.rounds += b.turn;
  }
  totW += r.win; totN += N;
  const pc = x => (x / N * 100).toFixed(0).padStart(4);
  console.log(e.id.padEnd(22) + String(e.realm).padStart(5) + " " + pc(r.win) + "  " + pc(r.lose) + "   " + pc(r.flee) + "   " + (r.rounds / N).toFixed(1));
}
if (totN) console.log("OVERALL_WIN_PCT: " + (totW / totN * 100).toFixed(2) + "%");
