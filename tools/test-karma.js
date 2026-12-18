#!/usr/bin/env node
/* Regression checks for karma symmetry, vow scaling, trials and old saves. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ROOT = path.join(__dirname, "..");
const ctx = vm.createContext({ console, Math });
vm.runInContext("globalThis.Game = {}", ctx);
const scripts = ["data/bundle.js", "js/util.js", "js/items.js", "js/sects.js", "js/family.js", "js/characters.js", "js/people.js", "js/chronicle.js", "js/activities.js", "js/talents.js", "js/paths.js", "js/status.js", "js/strategies.js", "js/raids.js", "js/quests.js", "js/tournament.js", "js/school.js", "js/karma.js", "js/achievements.js", "js/stats.js", "js/lifestyles.js", "js/soularts.js", "js/conditions.js", "js/state.js", "js/engine.js", "js/battle.js"];
for (const f of scripts) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
}
const K = ctx.Game.karma;
const good = K.payout(3, 90, 65, false);
const evil = K.payout(3, 90, 35, false);
if (Math.abs(good - evil) > 1) throw new Error("Equal-realm good and evil karma payouts diverged: " + good + " vs " + evil);
const equalRealmGood = K.payout(4, 120, 70, false);
const equalRealmEvil = K.payout(4, 120, 30, false);
if (equalRealmGood !== equalRealmEvil) throw new Error("Equal-realm alignment payout symmetry failed.");
const legacyMeta = K.fixMeta({ karma: 50, spent: 73, sunk: 12, upgrades: { t_savings: true, g_vow: true, e_vow: true } });
if (legacyMeta.spent !== 73 || legacyMeta.sunk !== 12 || !legacyMeta.upgrades.g_vow || !legacyMeta.upgrades.e_vow) {
  throw new Error("Karma migration lost spent karma or an unlocked vow.");
}
const G = ctx.Game;
G.state.newLife();
G.state.meta.upgrades.g_vow = true;
G.state.meta.upgrades.g_saint = true;
G.state.p.vow = "good";
G.state.p.stats.karma = 70;
if (G.karma.band(G.state.p) !== "good") throw new Error("Test life karma did not enter the good band: " + G.state.p.stats.karma);
const fullBandGuard = G.karma.mod(G.state.p, "guard");
G.state.p.stats.karma = 50;
const outOfBandGuard = G.karma.mod(G.state.p, "guard");
if (Math.abs(fullBandGuard - 0.26) > 1e-9 || Math.abs(outOfBandGuard - 0.065) > 1e-9) {
  throw new Error("Vow effect scaling mismatch: " + fullBandGuard + " in-band, " + outOfBandGuard + " out-of-band; band=" + G.karma.band(G.state.p) + "; node=" + JSON.stringify(G.karma.def("g_saint")) + "; vow=" + G.state.p.vow);
}
G.state.p.stats.karma = 70;
G.state.meta.karma = 5000;
G.state.meta.spent = 0;
G.state.meta.sunk = 0;
for (const n of G.karma.nodes()) G.state.meta.upgrades[n.id] = true;
G.state.p.vow = "neutral";
if (G.karma.flow(20) !== 20) throw new Error("Neutral vow reduced positive karma income.");
const karmaBeforeTrial = G.karma.available(G.state.meta);
const payoutBeforeTrial = G.karma.payout(4, 100, 70, false);
const accepted = G.karma.acceptTrial("trial_blood_moon");
if (accepted !== "trial_blood_moon" || G.karma.available(G.state.meta) !== karmaBeforeTrial - 45 || G.state.meta.sunk !== 45) {
  throw new Error("Trial acceptance did not charge its nonrefundable cost immediately.");
}
G.state.p.trial = accepted;
if (G.karma.payout(4, 100, 70, false) !== payoutBeforeTrial) throw new Error("Trial changed karma payout.");
G.state.meta.upgrades = { g_vow: true, g_mercy: true };
G.state.meta.karma = 500;
G.state.meta.spent = 180;
G.state.meta.sunk = 0;
const oldPlayer = JSON.parse(JSON.stringify(G.state.p));
delete oldPlayer.vow;
delete oldPlayer.trial;
delete oldPlayer.eventPacing;
const oldSave = { p: oldPlayer, meta: { karma: 250, lives: 4, spent: 180, upgrades: { t_savings: true, g_vow: true, g_mercy: true }, achievements: {} } };
const importError = G.state.importSave(JSON.stringify(oldSave));
if (importError || G.state.p.vow !== "good" || G.state.meta.spent !== 180 || G.state.meta.karma !== 250 || !G.state.meta.upgrades.g_mercy || !G.state.p.eventPacing || G.state.p.eventPacing.hardship !== 0 || Object.keys(G.state.p.eventPacing.lastFired).length) {
  throw new Error("Old-save import failed to migrate its vow or preserve karma accounting: " + (importError || "unexpected migrated state"));
}
if (!G.state.meta.history || G.state.meta.history.year !== G.state.p.age || G.state.meta.history.world.place !== oldPlayer.world.place || !Array.isArray(G.state.meta.history.ledger) || G.state.meta.history.ledger.length !== 0) {
  throw new Error("Old-save chronicle migration did not preserve its world state or initialize the shared history.");
}
G.sects.join(G.state.p, "Azure Cloud Sect");
const annals = G.chronicle.recentForSect("Azure Cloud Sect", 4);
if (!annals.length || annals[0].type !== "player_join" || annals[0].year !== G.state.meta.history.year) {
  throw new Error("Sect joining was not recorded in the shared sect annals.");
}
const historyYear = G.state.meta.history.year, historyCount = G.state.meta.history.ledger.length, sharedPlace = G.state.meta.history.world.place;
G.state.newLife();
if (G.state.meta.history.year !== historyYear || G.state.meta.history.ledger.length !== historyCount || G.state.meta.history.world.place !== sharedPlace || G.state.p.world.place !== sharedPlace) {
  throw new Error("Shared world history did not survive the start of a new life.");
}
console.log("✔ Karma symmetry, vow scaling, trial charging, old-save import and shared-history migration passed.");
