#!/usr/bin/env node
/* Heuristically proposes and (with --write) inserts `style` tags into:
     data/events/*.json, data/paths.json, data/sects.json, data/activities.json, data/items.json
   while preserving existing JSON formatting and key order cleanly.

   Usage:
     node tools/tag-lifestyles.js           (dry-run: prints coverage, shares, reachability, 40 least-certain tags)
     node tools/tag-lifestyles.js --write   (writes missing `style` tags cleanly into data JSON files)
*/
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const WRITE = process.argv.includes("--write");
const FORCE = process.argv.includes("--force");

const lsData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/lifestyles.json"), "utf8"));
const VALID_TAGS = lsData.tags;
const LIFESTYLES = lsData.lifestyles;

/* ---------- Minimal surgical JSON span parser (preserves formatting/order 100%) ---------- */
function parseSpans(src) {
  let i = 0;
  const n = src.length;
  function ws() { while (i < n && " \t\r\n".includes(src[i])) i++; }
  function readStr() {
    const start = i;
    i++; // "
    while (i < n) {
      if (src[i] === "\\") i += 2;
      else if (src[i] === '"') { i++; break; }
      else i++;
    }
    return { type: "string", start, end: i, raw: src.slice(start, i), val: JSON.parse(src.slice(start, i)) };
  }
  function readVal() {
    ws();
    const start = i;
    const ch = src[i];
    if (ch === '"') return readStr();
    if (ch === "{") {
      i++;
      const props = {};
      ws();
      while (i < n && src[i] !== "}") {
        const k = readStr();
        ws();
        if (src[i] === ":") i++;
        const v = readVal();
        props[k.val] = { keyStart: k.start, keyEnd: k.end, valStart: v.start, valEnd: v.end, node: v };
        ws();
        if (src[i] === ",") i++;
        ws();
      }
      if (src[i] === "}") i++;
      return { type: "object", start, end: i, props };
    }
    if (ch === "[") {
      i++;
      const items = [];
      ws();
      while (i < n && src[i] !== "]") {
        items.push(readVal());
        ws();
        if (src[i] === ",") i++;
        ws();
      }
      if (src[i] === "]") i++;
      return { type: "array", start, end: i, items };
    }
    while (i < n && !",}]\r\n \t".includes(src[i])) i++;
    return { type: "prim", start, end: i };
  }
  return readVal();
}

function makeInsertion(src, objSpan, afterKeys, tags) {
  if (!tags || !tags.length || !objSpan || objSpan.type !== "object") return null;
  if (objSpan.props.style && !FORCE) return null;
  if (objSpan.props.style && FORCE) {
    const p = objSpan.props.style;
    return { start: p.valStart, end: p.valEnd, text: JSON.stringify(tags) };
  }
  let anchor = null;
  for (const k of afterKeys) if (objSpan.props[k]) { anchor = objSpan.props[k]; break; }
  if (!anchor) return null;
  const objText = src.slice(objSpan.start, objSpan.end);
  const inline = !objText.includes("\n");
  if (inline) {
    return { start: anchor.valEnd, end: anchor.valEnd, text: ', "style": ' + JSON.stringify(tags) };
  }
  const lineStart = src.lastIndexOf("\n", anchor.keyStart) + 1;
  const indentMatch = src.slice(lineStart, anchor.keyStart).match(/^[ \t]*/);
  const indent = indentMatch ? indentMatch[0] : "  ";
  return { start: anchor.valEnd, end: anchor.valEnd, text: ",\n" + indent + '"style": ' + JSON.stringify(tags) };
}

function applyInsertions(src, ops) {
  if (!ops.length) return src;
  ops.sort((a, b) => b.start - a.start);
  let out = src;
  for (const op of ops) {
    out = out.slice(0, op.start) + op.text + out.slice(op.end);
  }
  return out;
}

/* ---------- Heuristic Scoring Engine ---------- */
const KW = [
  ["vengeance", /\b(avenge|revenge|vengeance|retaliate|payback|grudge|settle the score|vendetta|hunt down|punish)\b/i, 0.92],
  ["betrayal", /\b(betray|backstab|sell out|double[- ]cross|cheat on|secret tryst|affair|turn on|frame them|abandon)\b/i, 0.92],
  ["deceit", /\b(lie|lying|deceive|disguise|bluff|forge|steal|pickpocket|sneak|eavesdrop|bribe|flatter|scheme|trick|conspire|illusion)\b/i, 0.85],
  ["cruelty", /\b(kill|slay|murder|execute|torture|extort|rob|plunder|ransom|blackmail|poison|devour|corpse|slaughter|finish off|bully|crush)\b/i, 0.88],
  ["mercy", /\b(spare|forgive|mercy|rescue|save|heal|cure|shelter|comfort|beggar|medic|orphan)\b/i, 0.86],
  ["sacrifice", /\b(sacrifice|take the blow|shield them|give up your|burn lifespan|fast|endure pain|selfless|step in for)\b/i, 0.86],
  ["generosity", /\b(donate|gift|give gold|share|treat them|sponsor|charity|feed|pay for|send silver|offering)\b/i, 0.82],
  ["honor", /\b(honor|honour|fair duel|keep your word|promise|oath|integrity|stand firm|stand your ground|defend|protect|justice|bow respectfully|confront fairly)\b/i, 0.8],
  ["defiance", /\b(defy|rebel|refuse orders|talk back|walk out|break rule|challenge elder|scoff|spit|resist|unyielding|heaven)\b/i, 0.84],
  ["obedience", /\b(obey|kneel|submit|apologize|apologise|report|comply|follow order|headmaster|duties|elder|steward|bow low)\b/i, 0.78],
  ["scholarship", /\b(read|study|library|scripture|exam|alchemy|brew|refine|formation|investigate|ink|brush|scroll)\b/i, 0.78],
  ["nature", /\b(beast|wolf|tiger|fox|serpent|bird|pet|herb|tame|forest|woods|river|wilderness|garden|mountain stream|spirit grass)\b/i, 0.78],
  ["solitude", /\b(seclude|alone|meditate|quietly|solitude|hermit|withdraw|silent|slip away|stay away|keep to yourself|mountain cave)\b/i, 0.72],
  ["fellowship", /\b(friend|classmate|club|festival|partner|marry|propose|flirt|rally|allies|companion|gather|toast|help {?him|help {?her|help them)\b/i, 0.76],
  ["indulgence", /\b(wine|tavern|drink|banquet|feast|gamble|wager|pleasure|brothel|pavilion|slack|nap|laz|pillow)\b/i, 0.82],
  ["ambition", /\b(ambition|champion|top rank|ascend|throne|empire|lead|dominate|compete|enter tournament|tournament|challenge|rival|conquer|claim)\b/i, 0.76],
  ["greed", /\b(treasure|vault|loot|haggle|merchant|profit|sell|coins|gold|silver|pouch|hoard|greedy)\b/i, 0.7],
  ["restraint", /\b(wait|restraint|patience|calm|decline temptation|stay put|decline politely|hold back|steady|discipline)\b/i, 0.65],
  ["risk", /\b(gamble|dare|press on|unknown|abyss|storm|tribulation|lightning|trial|dangerous|plunge|risk)\b/i, 0.66],
  ["violence", /\b(fight|attack|brawl|duel|clash|ambush|punch|kick|draw sword|draw your weapon|spar|strike first|strike back|strike down)\b/i, 0.66]
];

function scoreChoice(ev, c) {
  const scores = {};
  const reasons = [];
  const add = (tag, w, conf, why) => {
    if (!VALID_TAGS.includes(tag)) return;
    scores[tag] = (scores[tag] || 0) + w;
    reasons.push({ tag, w, conf, why });
  };

  const label = String(c.label || "");
  const evText = String(ev.text || "");
  const evId = String(ev.id || "");
  const outTexts = (c.outcomes || []).map(o => String(o.text || "")).join(" ");
  const full = label + " " + outTexts;

  // 1. Effect signals (highest confidence)
  let hasRoll = false, hasMoralEffect = false, neutralWait = false;
  (c.outcomes || []).forEach(o => {
    if (o.chance !== undefined) hasRoll = true;
    const fx = o.effects || {};
    const actGold = fx.gold;
    if (fx.karma > 0) {
      hasMoralEffect = true;
      if (/\b(spare|forgive|heal|cure|save|rescue|medic|beggar|orphan|shelter|mercy|tend)\b/i.test(full)) add("mercy", 2.0, 0.88, "karma+mercy");
      else if (/\b(give|gift|donate|share|treat|sponsor|charity|feed|pay)\b/i.test(full)) add("generosity", 1.9, 0.86, "karma+give");
      else if (/\b(decline|refuse|resist|calm|quiet|hold back|wait|forbear)\b/i.test(full)) add("restraint", 1.8, 0.82, "karma+restraint");
      else if (/\b(obey|report|submit|kneel|bow|apolog|steward|elder|headmaster)\b/i.test(full)) add("obedience", 1.8, 0.82, "karma+obey");
      else if (/\b(duel|fair|oath|promise|honest|confront|stand|protect|defend|justice)\b/i.test(full)) add("honor", 1.9, 0.84, "karma+honor");
      else if (/\b(friend|classmate|partner|sibling|parent|family|ally|club)\b/i.test(full)) add("fellowship", 1.6, 0.78, "karma+bond");
      else if (fx.karma >= 2) add("mercy", 1.3, 0.72, "karma+" + fx.karma);
      else add("restraint", 1.2, 0.68, "karma+" + fx.karma);
    }
    if (fx.karma < 0) {
      hasMoralEffect = true;
      if (/\b(steal|pickpocket|cheat|bribe|lie|disguise|forge|spy|sabotage|trick|sneak|joke|throw .* off)\b/i.test(full)) add("deceit", 2.0, 0.86, "karma-deceit");
      else if (/\b(betray|affair|double[- ]cross|sell out|turn on)\b/i.test(full)) add("betrayal", 2.0, 0.88, "karma-betray");
      else if (/\b(wine|tavern|brothel|incense|pleasure|flirt|indulge|follow the heat)\b/i.test(full)) add("indulgence", 1.9, 0.82, "karma-indulge");
      else if (/\b(rob|plunder|extort|hoard|keep the gold|demand coin|ransom|seize)\b/i.test(full)) add("greed", 1.8, 0.82, "karma-greed");
      else if (/\b(avenge|revenge|payback|retaliate|punish|humiliate|teach .* a lesson)\b/i.test(full)) add("vengeance", 1.9, 0.84, "karma-vengeance");
      else add("cruelty", 1.7, 0.84, "karma" + fx.karma);
    }
    if (fx.ruthlessness > 0) add("cruelty", 1.4, 0.82, "ruthlessness+");
    if (fx.detachment > 0) add("solitude", 1.4, 0.78, "detachment+");
    if (fx.die || (fx.npc && fx.npc.die) || (o.npc && o.npc.die)) { add("cruelty", 2.3, 0.94, "kill"); hasMoralEffect = true; }
    if (fx.battle) {
      hasRoll = true;
      if (fx.battle.lethal) add("cruelty", 1.2, 0.8, "lethal battle");
      if (fx.battle.enemy && fx.battle.enemy.cast === "bully") add("vengeance", 1.3, 0.78, "vs bully");
      if (fx.battle.win && fx.battle.win.effects && fx.battle.win.effects.karma > 0) { add("honor", 1.5, 0.85, "win karma+"); hasMoralEffect = true; }
      if (fx.battle.win && fx.battle.win.effects && fx.battle.win.effects.karma < 0) { add("cruelty", 1.6, 0.85, "win karma-"); hasMoralEffect = true; }
    }
    if (fx.leaveSect) { add("defiance", 2.2, 0.92, "leaveSect"); }
    if (fx.merit > 0) { add("obedience", 1.4, 0.82, "merit+"); add("fellowship", 0.8, 0.65, "sect"); }
    if (fx.merit < 0) add("defiance", 1.3, 0.76, "merit-");
    if (fx.intelligence >= 3 && !fx.battle) add("scholarship", 1.15, 0.74, "int+" + fx.intelligence);
    if (actGold > 25 && !fx.merit && !(fx.karma > 0) && /\b(take|pocket|demand|claim|keep|steal|sell|bet|reward|gold|silver)\b/i.test(full)) add("greed", 1.1, 0.68, "gold+");
    if (actGold < 0 && !fx.items && !(fx.karma < 0) && /\b(give|gift|donate|share|treat|sponsor|pay|help|buy|lend|feed|tip)\b/i.test(label)) {
      if (/bribe|wager|bet|tavern|wine|brothel/i.test(full)) add("indulgence", 1.2, 0.74, "indulge gold");
      else add("generosity", 1.2, 0.74, "gift gold");
    }
    if (fx.bond > 0 || (fx.npc && fx.npc.bond > 0) || (o.npc && o.npc.bond > 0) || fx.partner || fx.castBond) {
      add("fellowship", 1.4, 0.82, "bond+");
    }
    if ((fx.npc && fx.npc.bond < 0) || (o.npc && o.npc.bond < 0)) {
      if (/\b(argue|defy|refuse order|talk back|challenge)\b/i.test(label)) add("defiance", 1.2, 0.72, "argue");
      else if (/\b(alone|cultivate|busy|miss|stay in|withdraw|leave)\b/i.test(label)) add("solitude", 1.1, 0.68, "aloof");
    }
    if (fx.learnPath && /\b(study|manual|scroll|read|tablet|jade slip|stele)\b/i.test(full)) add("scholarship", 1.25, 0.76, "learnPath");
    else if (fx.learnPath) add("ambition", 1.15, 0.74, "seek path");
    if (fx.raid) add("risk", 1.5, 0.82, "raid");
    if (fx.meet && fx.meet.rel === "pet") add("nature", 2.2, 0.94, "pet");
    if (fx.meet && fx.meet.rel === "rival") add("ambition", 1.2, 0.72, "rival");
    if (fx.health < 0 && fx.karma > 0) add("sacrifice", 1.8, 0.86, "hurt for good");
  });

  // 2. Keyword signals in choice label (strongest weight) and outcome/event context
  KW.forEach(([tag, re, baseConf]) => {
    if (re.test(label)) {
      add(tag, 1.8, baseConf, "label:" + tag);
    } else if (re.test(outTexts) && !/steal|rob|kill|betray|spare/.test(tag)) {
      add(tag, 0.75, Math.max(0.45, baseConf - 0.18), "outcome:" + tag);
    } else if ((tag === "nature" || tag === "scholarship" || tag === "indulgence" || tag === "vengeance") && re.test(evText) && !/decline|leave|walk away|ignore|stay out/i.test(label)) {
      add(tag, 0.75, 0.56, "ev:" + tag);
    }
  });

  // Specific context adjustments for reachability & balance
  if (/^walk away$|^leave$|^ignore it$|^say nothing$|^move on$|^do nothing$|^wait$|^not yet$|^stay out of it$/i.test(label.trim())) {
    if (!hasMoralEffect && Object.keys(scores).length <= 1) neutralWait = true;
    else add("restraint", 1.1, 0.62, "decline");
  }
  if (/beast|wolf|pet|hound|fox|tiger/i.test(evId + " " + label) && !/slay|kill|skin|roast/i.test(label)) add("nature", 1.1, 0.72, "beast");
  if (/club|school|festival|relay|exam|lesson/i.test(evId)) {
    if (/study|exam|library|read|quiz/i.test(full)) add("scholarship", 1.2, 0.78, "school study");
    if (/club|festival|relay|friend|partner|classmate/i.test(full) && !/refuse|quit|alone/i.test(label)) add("fellowship", 1.0, 0.7, "school social");
  }
  if (/tourney|tf_|ti_/.test(evId)) {
    if (/cheat|poison|sabotage|bribe/i.test(label)) add("deceit", 1.5, 0.85, "tourney");
    else if (/fight|give all|aim for top|accept/i.test(label)) add("ambition", 1.0, 0.68, "tourney");
  }
  if (/r18|furnace|dual|flirt|affair|cheating/i.test(evId)) {
    if (/affair|secret|sneak|hide|deny/i.test(full)) add("betrayal", 1.5, 0.82, "affair");
    else if (/refuse|loyal|faithful|decline/i.test(label)) add("honor", 1.4, 0.78, "faithful");
    else if (/alone|cultivate alone/i.test(label)) add("solitude", 1.5, 0.82, "solo");
    else if (!/refuse|decline/i.test(label)) add("indulgence", 1.5, 0.78, "romance");
  }
  if (hasRoll && scores.violence && !scores.risk && !scores.restraint && !scores.mercy) {
    add("risk", 0.9, 0.6, "risk roll");
  }

  if (neutralWait && !hasMoralEffect) return { tags: [], conf: 1, why: "neutral" };

  // Rank tags, drop very low noise, cap at 3
  const ranked = Object.entries(scores)
    .filter(([, v]) => v >= 0.9)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  if (!ranked.length) return { tags: [], conf: 1, why: "neutral" };

  const tags = ranked.map(x => x[0]);
  const topReasons = ranked.map(([t]) => {
    const best = reasons.filter(r => r.tag === t).sort((a, b) => b.conf - a.conf)[0];
    return best ? best.conf : 0.55;
  });
  const conf = Math.min(...topReasons);
  const whyStr = ranked.map(([t, v]) => t + "(" + v.toFixed(1) + ")").join(", ");
  return { tags, conf: Math.round(conf * 100) / 100, why: whyStr };
}

function scoreManual(d) {
  const txt = (d.name + " " + (d.desc || "") + " " + (d.element || "") + " " + (d.ethos || "") + " " + (d.sub || "")).toLowerCase();
  const s = {};
  const add = (t, w) => { s[t] = (s[t] || 0) + w; };
  if (d.ethos === "ruthless" || (d.karma && d.karma < 0)) { add("cruelty", 2); add("ambition", 1); }
  if (d.ethos === "righteous" || (d.karma && d.karma > 0)) { add("honor", 2); add("mercy", 1); }
  if (d.ethos === "subtle") { add("restraint", 1.5); add("solitude", 1.5); }
  if (d.ethos === "proud") { add("ambition", 1.5); add("defiance", 1.5); }
  if (/blade|sword|spear|sabre|fist|dragon|hegemony|execution/.test(txt)) add("violence", 1.5);
  if (/gluttony|blood|demon|corpse|slaughter|vampir|soul devour/.test(txt)) add("cruelty", 2.2);
  if (/beast|wolf|tiger|fox|tamer|wild|nature|wood|verdant/.test(txt)) add("nature", 2.0);
  if (/alchemy|elixir|pill|herb|formation|scholar|mirror|reality|illusion/.test(txt)) add("scholarship", 1.8);
  if (/shadow|assassin|phantom|stealth|ghost|poison|toxic/.test(txt)) add("deceit", 1.6);
  if (/thunder|lightning|heaven|defy|prohibit|gravity/.test(txt)) add("defiance", 1.6);
  if (/lotus|heal|life|serenity|saint|pure|calm/.test(txt)) add("mercy", 1.5);
  if (/merchant|gold|ledger/.test(txt)) add("greed", 1.6);
  if (/wine|carefree|drifter|cloud|wind/.test(txt)) add("indulgence", 1.4);
  if (/revenge|avenger|wrath/.test(txt)) add("vengeance", 1.8);
  const tags = Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  return { tags, conf: tags.length ? 0.72 : 1, why: tags.join(",") };
}

function scoreActivity(a) {
  const id = a.id || "", grp = a.group || "", txt = (a.label + " " + (a.desc || "")).toLowerCase();
  const map = {
    practice_woods: ["solitude", "restraint", "nature"],
    hunt: ["violence", "nature", "risk"],
    tame_beast: ["nature", "mercy", "solitude"],
    explore_ruins: ["risk", "scholarship", "greed"],
    odd_jobs: ["restraint", "obedience"],
    gamble: ["indulgence", "greed", "risk"],
    herbalist: ["scholarship", "nature"],
    blacksmith: ["violence", "ambition"],
    black_market: ["deceit", "greed"],
    beg: ["restraint", "humility"],
    steal: ["deceit", "greed", "risk"],
    rob: ["cruelty", "violence", "greed"],
    kill_stranger: ["cruelty", "violence"],
    pleasure_house: ["indulgence", "fellowship"],
    sect_library: ["scholarship", "restraint", "obedience"],
    sect_sparring: ["violence", "ambition", "fellowship"],
    sect_alchemy: ["scholarship", "restraint"]
  };
  if (map[id]) return { tags: map[id].filter(t => VALID_TAGS.includes(t)).slice(0, 3), conf: 0.9, why: "act:" + id };
  if (grp === "Shops") return { tags: [], conf: 1, why: "neutral shop" };
  const s = {};
  if (/sect|elder|duty|patrol/.test(txt)) { s.obedience = 1.5; s.fellowship = 1; }
  if (/tame|beast|pet/.test(txt)) s.nature = 2;
  if (/steal|bribe|smuggl|spy/.test(txt)) { s.deceit = 1.8; s.greed = 1.2; }
  if (/kill|assault|rob|raid|blackmail/.test(txt)) { s.cruelty = 2; s.violence = 1.5; }
  if (/study|read|meditat|alchemy|refine/.test(txt)) { s.scholarship = 1.5; s.restraint = 1.2; }
  if (/drink|wine|brothel|fling|feast|flirt/.test(txt)) { s.indulgence = 1.8; s.fellowship = 1; }
  if (/hunt|spar|fight|train|body/.test(txt)) { s.violence = 1.5; s.risk = 1.2; }
  if (/help|heal|donate|charity/.test(txt)) { s.mercy = 1.6; s.generosity = 1.5; }
  const tags = Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  return { tags, conf: tags.length ? 0.65 : 1, why: "act-heur" };
}

function scoreItem(it) {
  const txt = (it.id + " " + it.name + " " + it.desc).toLowerCase();
  const s = {};
  if (/wine|gourd/.test(txt)) { s.indulgence = 2; s.solitude = 1; }
  if (/antidote|antitoxin|cure|purg/.test(txt)) { s.mercy = 1.4; s.restraint = 1.4; }
  else if (/poison|venom|toxic|assassin|dagger|blood|skull|corpse|bone|void_splitter/.test(txt)) { s.cruelty = 1.8; s.deceit = 1.2; }
  if (/clarity|incense|sage|jade_robe|circlet|spirit_slip|codex/.test(txt)) { s.scholarship = 1.5; s.restraint = 1.4; }
  if (/beast|wolf|tiger|dragon|lotus|ginseng|antitoxin/.test(txt)) { s.nature = 1.6; }
  if (/heavenpiercer|emperor|crown|thunder/.test(txt)) { s.ambition = 1.5; s.honor = 1.2; }
  if (/mercy|elixir_of_life|longevity/.test(txt)) { s.restraint = 1.2; }
  const tags = Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  return { tags, conf: tags.length ? 0.6 : 1, why: "item" };
}

const SECT_TAGS = {
  "Azure Cloud Sect": ["honor", "obedience", "restraint"],
  "Heavenly Sword Pavilion": ["honor", "violence", "ambition"],
  "Blood Moon Sect": ["cruelty", "violence", "ambition"],
  "Shadow Lotus Cult": ["deceit", "betrayal", "risk"],
  "Verdant Pill Pavilion": ["scholarship", "restraint", "generosity"],
  "Golden Ledger Guild": ["greed", "fellowship", "deceit"],
  "Hundred Beasts Valley": ["nature", "fellowship", "solitude"]
};

/* ---------- Run across all data files ---------- */
const lowConf = [];
const tagCounts = {};
VALID_TAGS.forEach(t => (tagCounts[t] = 0));
let totalChoiceCount = 0, taggedChoiceCount = 0, moralChoiceCount = 0, moralTaggedCount = 0, totalTagApps = 0;
const lifestyleReach = {};
LIFESTYLES.forEach(l => (lifestyleReach[l.id] = 0));

const moralFx = fx => fx && (fx.karma !== undefined || fx.die || (fx.npc && fx.npc.die) || (fx.battle && fx.battle.lethal));
const moralTxt = s => /\b(kill|slay|execute|murder|steal|rob|plunder|extort|betray|backstab|sell out|spare|mercy|forgive)\b/i.test(String(s || ""));

const filesChanged = [];

// 1. Events
const evFiles = fs.readdirSync(path.join(ROOT, "data/events")).filter(f => f.endsWith(".json")).sort();
for (const fname of evFiles) {
  const rel = "data/events/" + fname;
  const fullPath = path.join(ROOT, rel);
  const src = fs.readFileSync(fullPath, "utf8");
  const json = JSON.parse(src);
  const span = parseSpans(src);
  const ops = [];

  json.forEach((ev, ei) => {
    const evSpan = span.items[ei];
    const chSpan = evSpan && evSpan.props.choices && evSpan.props.choices.node;
    (ev.choices || []).forEach((c, ci) => {
      totalChoiceCount++;
      const res = scoreChoice(ev, c);
      const tags = (c.style && !FORCE) ? c.style : res.tags;
      const isMoral = moralTxt(c.label) || (c.outcomes || []).some(o => moralFx(o.effects) || moralFx(o.npc ? { npc: o.npc } : null));
      if (isMoral) {
        moralChoiceCount++;
        if (tags && tags.length) moralTaggedCount++;
      }
      if (tags && tags.length) {
        taggedChoiceCount++;
        tags.forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1; totalTagApps++; });
        LIFESTYLES.forEach(l => {
          const sum = tags.reduce((s, t) => s + ((l.affinity && l.affinity[t]) || 0), 0);
          if (sum > 0) lifestyleReach[l.id]++;
        });
        if (!c.style || FORCE) {
          lowConf.push({ where: fname + ":" + ev.id + "#" + (ci + 1), label: c.label, tags, conf: res.conf, why: res.why });
          const cNode = chSpan && chSpan.items[ci];
          const op = makeInsertion(src, cNode, ["if", "label"], tags);
          if (op) ops.push(op);
        }
      }
    });
  });

  if (ops.length && WRITE) {
    const next = applyInsertions(src, ops);
    if (next !== src) { fs.writeFileSync(fullPath, next, "utf8"); filesChanged.push(rel); }
  }
}

// 2. Paths, Sects, Activities, Items
function processContainer(rel, getArr, getSpanArr, afterKeys, scorer) {
  const fullPath = path.join(ROOT, rel);
  const src = fs.readFileSync(fullPath, "utf8");
  const json = JSON.parse(src);
  const span = parseSpans(src);
  const arr = getArr(json);
  const sArr = getSpanArr(span);
  const ops = [];
  arr.forEach((item, idx) => {
    const res = scorer(item);
    const tags = (item.style && !FORCE) ? item.style : res.tags;
    if (tags && tags.length && (!item.style || FORCE)) {
      lowConf.push({ where: rel + ":" + (item.id || item.name), label: item.name || item.label || item.id, tags, conf: res.conf, why: res.why });
      const op = makeInsertion(src, sArr[idx], afterKeys, tags);
      if (op) ops.push(op);
    }
  });
  if (ops.length && WRITE) {
    const next = applyInsertions(src, ops);
    if (next !== src) { fs.writeFileSync(fullPath, next, "utf8"); filesChanged.push(rel); }
  }
}

processContainer("data/paths.json", j => j.paths, s => s.props.paths.node.items, ["id", "name"], scoreManual);
processContainer("data/sects.json", j => j, s => s.items, ["alignment", "name"], s => ({ tags: SECT_TAGS[s.name] || [], conf: 0.95, why: "sect" }));
processContainer("data/activities.json", j => j.activities, s => s.props.activities.node.items, ["group", "id"], scoreActivity);
processContainer("data/items.json", j => j, s => s.items, ["type", "id"], scoreItem);

/* ---------- Report ---------- */
console.log("\n=== LIFESTYLE TAGGING REPORT (" + (WRITE ? "WRITE MODE" : "DRY RUN") + ") ===");
console.log("Choice coverage (all)   : " + taggedChoiceCount + "/" + totalChoiceCount + " (" + (taggedChoiceCount / totalChoiceCount * 100).toFixed(1) + "%)");
console.log("Moral choice coverage   : " + moralTaggedCount + "/" + moralChoiceCount + " (" + (moralChoiceCount ? (moralTaggedCount / moralChoiceCount * 100).toFixed(1) : 100) + "%)");

console.log("\nTag distribution (share across " + totalTagApps + " choice tags; target max <= 15%):");
Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).forEach(([t, n]) => {
  const share = totalTagApps ? (n / totalTagApps * 100).toFixed(1) : "0.0";
  console.log("  " + t.padEnd(14) + String(n).padStart(5) + "  (" + share + "%)" + (parseFloat(share) > 15 ? "  [! >15%]" : ""));
});

console.log("\nLifestyle reachability (% of " + totalChoiceCount + " total choices with +fit; target >= 3%):");
LIFESTYLES.map(l => [l.id, lifestyleReach[l.id]]).sort((a, b) => a[1] - b[1]).forEach(([id, n]) => {
  const pct = (n / totalChoiceCount * 100).toFixed(1);
  console.log("  " + id.padEnd(18) + String(n).padStart(5) + "  (" + pct + "%)" + (parseFloat(pct) < 3 ? "  [! <3%]" : ""));
});

console.log("\n40 Least-Certain Proposed Tags:");
lowConf.sort((a, b) => a.conf - b.conf).slice(0, 40).forEach((x, idx) => {
  console.log("  " + String(idx + 1).padStart(2) + ". [" + x.conf.toFixed(2) + "] " + x.where + " (\"" + x.label + "\") -> " + JSON.stringify(x.tags) + " (" + x.why + ")");
});

if (WRITE) {
  console.log("\nFiles changed: " + filesChanged.length + " -> " + filesChanged.join(", "));
}
