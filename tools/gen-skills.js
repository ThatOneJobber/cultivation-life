#!/usr/bin/env node
/* Generates data/skills.json: three skills for every rank (1-9) of every cultivation manual.
   It is a one-off helper: after it has run, data/skills.json is plain data you can edit by hand.
   Running it again overwrites hand edits, so only do that on purpose.

   Usage:  node tools/gen-skills.js
   Deterministic: the same manuals always give the same skills. */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const paths = JSON.parse(fs.readFileSync(path.join(ROOT, "data/paths.json"), "utf8"));
const fxData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/skillfx.json"), "utf8")).effects;

function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const NOUN = {
  bleed: ["Rend", "Lacerate", "Gash", "Flay", "Serration", "Opened Vein"],
  burn: ["Scorch", "Cinder", "Ember Lash", "Flare", "Pyre", "Brand of Flame"],
  poison: ["Venom", "Blight", "Taint", "Fang", "Creeping Bane", "Toxin"],
  lifesteal: ["Leech", "Siphon", "Feast", "Communion", "Thirst", "Sip of Life"],
  pierce: ["Needle", "Lance", "Skewer", "Thrust", "Spearpoint", "Piercing Ray"],
  keen: ["Edge", "Glint", "Hawk Strike", "True Cut", "Eye Strike", "Fine Line"],
  sunder: ["Breaker", "Crush", "Cleave", "Shatter", "Hammerfall", "Rift"],
  stun: ["Thunderclap", "Daze", "Concussion", "Staggering Palm", "Bell Toll", "Hammer Blow"],
  drain: ["Wither", "Hollow", "Sap", "Starvation", "Dry Well", "Quench"],
  execute: ["Reaper", "Final Cut", "Coup", "Last Breath", "Verdict", "Harvest"],
  flurry: ["Barrage", "Cascade", "Storm", "Flurry", "Rain", "Hundred Strikes"],
  recoil: ["Fury", "Rampage", "Frenzy", "Reckless Charge", "Berserk", "Wild Swing"],
  opener: ["Ambush", "First Light", "Ambuscade", "Sudden Strike", "Dawn Blow", "Opening Gambit"],
  desperate: ["Last Stand", "Cornered Beast", "Dying Blow", "Spite", "Defiance", "Wounded Roar"],
  mark: ["Brand", "Sign", "Hunter's Mark", "Doom Sigil", "Target Seal", "Verdict Seal"],
  silence: ["Seal", "Hush", "Gag", "Quiet Hand", "Muffle", "Vow of Silence"],
  hex: ["Curse", "Hex", "Malison", "Jinx", "Withering Gaze", "Evil Eye"],
  reflect: ["Mirror", "Rebound", "Thorn", "Echo", "Spiked Shell", "Turning Wall"],
  riposte: ["Counter", "Riposte", "Parry", "Answer", "Return Blow", "Reversal"],
  cleanse: ["Purge", "Purity", "Clear Spring", "Rinse", "Absolution", "Atonement"],
  absorb: ["Sponge", "Sink", "Deep Well", "Drinking Stance", "Swallow", "Draw"],
  stoneskin: ["Stoneskin", "Bastion", "Rock Stance", "Fortress", "Mountain Pose", "Iron Hide"],
  regen: ["Bloom", "Mending", "Renewal", "Spring", "Growth", "Soothing Rain"],
  lifebloom: ["Lotus", "Blossom", "Shell of Life", "Bud", "Garden", "Seed of Life"],
  rally: ["Second Wind", "Gathering", "Deep Breath", "Still Pool", "Draught", "Focus"],
  haste: ["Quickening", "Gale", "Blink", "Swiftness", "Tailwind", "Lightfoot"],
  charge: ["Gathering Storm", "Wind-up", "Coil", "Resolve", "Overdraw", "Held Breath"],
  fortune: ["Omen", "Favour", "Lucky Star", "Augury", "Providence", "Clear Eye"],
  free: ["Open Gate", "Emptiness", "No-Mind", "Free Flow", "Unburdened Step", "Wu Wei"]
};
const FXADJ = { bleed: "Crimson", burn: "Blazing", poison: "Venomous", lifesteal: "Hungry", pierce: "Piercing", keen: "True", sunder: "Shattering", stun: "Thundering", drain: "Withering", execute: "Merciless", flurry: "Swift", recoil: "Reckless", opener: "Ambushing", desperate: "Desperate", mark: "Branded", silence: "Silent", hex: "Accursed", reflect: "Mirrored", riposte: "Answering", cleanse: "Pure", absorb: "Thirsty", stoneskin: "Stone", regen: "Verdant", lifebloom: "Blooming", rally: "Steadying", haste: "Quickened", charge: "Gathering", fortune: "Lucky", free: "Unbound" };
const BAND = [
  ["Faint", "Humble", "Early", "Little", "Steady", "Quiet", "Plain", "Young"],
  ["Rising", "Iron", "Silent", "Tidal", "Hollow", "Pale", "Jade", "Thorned", "Dusk"],
  ["Heavenly", "Void", "Radiant", "Ancient", "Ruthless", "Starlit", "Thousandfold", "Undying"],
  ["Primordial", "Celestial", "Eternal", "Sovereign", "Nine-Heaven", "World-Ending", "Immortal"]
];
const bandOf = r => (r <= 2 ? 0 : r <= 5 ? 1 : r <= 8 ? 2 : 3);

const ROLE_FX = { attack: [], defense: [], vitality: [], support: [], cultivation: [] };
Object.keys(fxData).forEach(id => fxData[id].roles.forEach(r => ROLE_FX[r].push(id)));
const SUBS = { attack: ["blade", "fist", "spell", "soul", "strike"], defense: ["evasion", "barrier", "warding"], vitality: ["endurance", "rebirth", "healing"], support: ["curse", "formation", "alchemy", "blessing"], cultivation: ["refining", "meditation", "absorption", "breathing"] };
const SUB_BIAS = { // a manual's own sub steers the effects its skills favour
  blade: ["keen", "bleed", "flurry", "opener", "riposte"], fist: ["stun", "sunder", "flurry", "recoil", "desperate"], spell: ["burn", "pierce", "silence", "mark", "charge"],
  soul: ["drain", "hex", "silence", "execute", "lifesteal"], body: ["stoneskin", "reflect", "regen", "absorb", "recoil"], blessing: ["regen", "rally", "fortune", "cleanse", "haste"],
  absorption: ["rally", "absorb", "drain", "lifebloom"], breathing: ["rally", "regen", "free", "cleanse"], evasion: ["riposte", "haste", "opener", "fortune"],
  curse: ["hex", "mark", "silence", "poison"], refining: ["free", "charge", "rally"], meditation: ["rally", "regen", "cleanse", "fortune"], healing: ["regen", "lifebloom", "cleanse"],
  rebirth: ["regen", "lifebloom", "stoneskin", "cleanse"], barrier: ["reflect", "absorb", "stoneskin"], alchemy: ["poison", "regen", "cleanse", "haste"], endurance: ["stoneskin", "regen", "reflect"], formation: ["mark", "silence", "reflect", "charge"]
};
const PATHS = { // [types for the three options, favoured effects]
  soul_eater: [["attack", "support", "defense"], ["drain", "hex", "silence", "execute", "lifesteal", "mark"]],
  barbarian: [["attack", "vitality", "defense"], ["recoil", "desperate", "stoneskin", "stun", "regen", "sunder"]],
  vampirism: [["attack", "vitality", "support"], ["lifesteal", "bleed", "regen", "drain", "execute", "hex"]],
  corpse_king: [["vitality", "defense", "attack"], ["regen", "stoneskin", "poison", "reflect", "absorb", "cleanse"]],
  sword_king: [["attack", "defense", "support"], ["keen", "pierce", "riposte", "flurry", "opener", "execute"]],
  toxic_master: [["attack", "support", "vitality"], ["poison", "hex", "cleanse", "mark", "silence", "bleed"]],
  spirit_sword: [["attack", "defense", "support"], ["pierce", "keen", "rally", "haste", "charge", "reflect"]],
  beast_sovereign: [["attack", "vitality", "support"], ["bleed", "flurry", "regen", "haste", "recoil", "stun"]],
  thunder_dao: [["attack", "support", "defense"], ["stun", "burn", "charge", "haste", "pierce", "sunder"]],
  formation_grandmaster: [["support", "defense", "attack"], ["mark", "silence", "reflect", "absorb", "charge", "hex"]],
  alchemy_saint: [["vitality", "support", "attack"], ["regen", "cleanse", "lifebloom", "poison", "haste", "rally"]],
  shadow_walker: [["defense", "attack", "support"], ["riposte", "opener", "haste", "keen", "mark", "silence"]],
  heavenly_demon: [["attack", "support", "defense"], ["recoil", "hex", "execute", "drain", "desperate", "burn"]],
  diamond_zen: [["defense", "vitality", "support"], ["stoneskin", "reflect", "regen", "cleanse", "absorb", "fortune"]],
  puppet_master: [["support", "attack", "defense"], ["mark", "silence", "charge", "haste", "flurry", "sunder"]],
  fate_weaver: [["support", "defense", "attack"], ["fortune", "mark", "riposte", "charge", "hex", "keen"]],
  dragon_blood: [["attack", "vitality", "defense"], ["burn", "recoil", "stoneskin", "lifesteal", "sunder", "stun"]]
};
const PATH_SUB = { soul_eater: "soul", barbarian: "fist", vampirism: "blade", corpse_king: "endurance", sword_king: "blade", toxic_master: "curse", spirit_sword: "blade", beast_sovereign: "fist", thunder_dao: "spell", formation_grandmaster: "formation", alchemy_saint: "alchemy", shadow_walker: "evasion", heavenly_demon: "soul", diamond_zen: "warding", puppet_master: "formation", fate_weaver: "blessing", dragon_blood: "fist" };
const METHOD_TYPES = { attack: ["attack", "support", "defense"], defense: ["defense", "attack", "vitality"], vitality: ["vitality", "defense", "support"], support: ["support", "attack", "vitality"], cultivation: ["cultivation", "support", "vitality"] };
const GENERIC = /\b(Method|Sutra|Canon|Scripture|Manual|Art|Technique|Classic|Treatise|Form|Basic|Primer|Verses)\b/g;

const byId = {};
paths.paths.forEach(d => { byId[d.id] = d; });
function rootOf(d) { return d.kind === "evolved" ? byId[d.from] : d; }

function profile(d) {
  if (d.kind === "method" || d.kind === "common") {
    const types = METHOD_TYPES[d.type] || METHOD_TYPES.attack;
    return { types, bias: (SUB_BIAS[d.sub] || []).slice() };
  }
  if (d.kind === "hybrid") { const a = PATHS[d.parents[0]], b = PATHS[d.parents[1]]; return { types: a[0], bias: a[1].slice(0, 3).concat(b[1].slice(0, 3)) }; }
  const b = PATHS[rootOf(d).id];
  return { types: b[0], bias: b[1] };
}

function motifOf(d) {
  let m = d.name.replace(GENERIC, "").replace(/\s+/g, " ").trim();
  if (!m) m = d.name;
  const w = m.split(" ");
  return w.length > 2 ? w.slice(0, 2).join(" ") : m;
}

const out = {};
let total = 0;
paths.paths.forEach(d => {
  if (d.kind === "common") return;
  const start = d.tierStart || 1, R = rng(d.id), prof = profile(d), motif = motifOf(d), motif1 = "the " + motif.split(" ").slice(-1)[0];
  const used = new Set(), names = new Set(), fxCount = {}, list = [];
  const pickw = (arr, w) => { let r = R() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; };
  for (let rank = start; rank <= 9; rank++) {
    const types = prof.types.slice();
    if (rank % 3 === 0) types[2] = types[0];
    const rankFx = new Set();
    types.forEach((type, k) => {
      const letter = "abc"[k];
      const cand = ROLE_FX[type];
      const nfx = rank <= 2 ? 1 : rank <= 6 ? (R() < 0.5 ? 1 : 2) : rank <= 8 ? 2 : (R() < 0.5 ? 2 : 3);
      let fx = null;
      for (let attempt = 0; attempt < 40 && !fx; attempt++) {
        const chosen = [];
        for (let i = 0; i < nfx; i++) {
          const pool = cand.filter(x => !chosen.includes(x) && !(i === 0 && rankFx.has(x)));
          const w = pool.map(x => (prof.bias.includes(x) ? 10 : 1) / (1 + (fxCount[x] || 0) * 0.5));
          chosen.push(pickw(pool, w));
        }
        const sig = type + "|" + chosen.slice().sort().join(",");
        if (!used.has(sig)) { used.add(sig); fx = chosen; }
      }
      if (!fx) fx = [cand[Math.floor(R() * cand.length)]];
      fx.forEach(x => { fxCount[x] = (fxCount[x] || 0) + 1; });
      rankFx.add(fx[0]);
      // the core: a sub that fits the type, favouring the manual's own flavour
      const subs = SUBS[type];
      const own = d.sub || PATH_SUB[rootOf(d).id] || (d.parents && PATH_SUB[d.parents[0]]);
      const sub = own && subs.includes(own) && R() < 0.7 ? own : subs[Math.floor(R() * subs.length)];
      // name
      const noun = NOUN[fx[0]][Math.floor(R() * NOUN[fx[0]].length)], band = BAND[bandOf(rank)], badj = band[Math.floor(R() * band.length)];
      const pat = Math.floor(R() * 4);
      let name = pat === 0 ? motif + " " + noun : pat === 1 ? badj + " " + noun : pat === 2 && fx.length > 1 ? FXADJ[fx[1]] + " " + noun : noun + " of " + motif1;
      let tries = 0;
      while (names.has(name) && tries++ < 12) name = (tries % 2 ? badj : FXADJ[fx[fx.length - 1]]) + " " + motif + " " + noun;
      if (names.has(name)) name += " " + ["I", "II", "III", "IV", "V", "VI"][tries % 6];
      names.add(name);
      // passive bonus
      const r = rank - 1, mods = {};
      const rd = x => Math.round(x * 1000) / 1000;
      if (type === "attack") mods.power = rd(1.2 + 0.45 * r);
      else if (type === "defense") mods.guard = rd(0.012 + 0.0045 * r);
      else if (type === "vitality") mods.regen = rd(0.15 + 0.07 * r);
      else if (type === "support") { if (sub === "formation" || sub === "alchemy") mods.intelligence = rd(0.8 + 0.4 * r); else mods.luck = rd(0.5 + 0.25 * r); }
      else mods.qiMult = rd(0.012 + 0.004 * r);
      list.push({ id: d.id + "_r" + rank + letter, name, tier: rank, type, sub, fx, mods });
      total++;
    });
  }
  out[d.id] = list;
});
fs.writeFileSync(path.join(ROOT, "data/skills.json"), JSON.stringify(out));
console.log("Wrote data/skills.json: " + total + " skills for " + Object.keys(out).length + " manuals.");
