"use strict";
const assert = require("assert");
const { lintEvents } = require("./event-lint.js");

const parse = expression => {
  const m = /^(!?)([A-Za-z]+)(?::([A-Za-z0-9_ ]+?))?\s*(?:(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?))?$/.exec(String(expression).trim());
  return m ? { neg: m[1] === "!", name: m[2], arg: m[3], op: m[4], num: m[5] === undefined ? undefined : Number(m[5]) } : null;
};
const makeEvent = (id, extra) => Object.assign({ id, text: "Test event", choices: [{ label: "Continue", outcomes: [{ text: "Done", effects: {} }] }] }, extra || {});
function run(events, missions) {
  return lintEvents({ events, missions: missions || [], fileOf: Object.fromEntries(events.map(e => [e.id, "fixture.json"])), poolWeights: { life: 1 }, parse });
}

const chain = makeEvent("entry", { choices: [{ label: "Continue", outcomes: [{ text: "Go", effects: { next: "follow_up", setFlags: ["readLater"] } }] }] });
const follow = makeEvent("follow_up", { weight: 0, if: ["flag:readLater"] });
const valid = run([chain, follow]);
assert(!valid.warnings.some(w => /follow_up.*no random/.test(w)), "a next-linked event should be reachable");
assert(!valid.errors.length, "a flag set on the entry path should not be an unknown read");

const impossible = makeEvent("impossible", { minAge: 30, if: ["age<20"] });
const contradictionResult = run([impossible]);
assert(contradictionResult.warnings.some(w => /impossible.*provably impossible/.test(w)), "contradictory event bounds should be reported");

const dead = makeEvent("dead", { weight: 0 });
const unreachableResult = run([makeEvent("entry"), dead]);
assert(unreachableResult.warnings.some(w => /dead.*no random/.test(w)), "zero-weight unlinked events should be reported as unreachable");

const writer = makeEvent("writer", { choices: [{ label: "Set", outcomes: [{ text: "Set", effects: { setFlags: ["neverRead"] } }] }] });
assert(run([writer]).warnings.some(w => /neverRead.*written but never read/.test(w)), "write-only player flags should be reported");

const engineFlag = makeEvent("engine_flag", { if: ["flag:hunted"] });
assert(!run([engineFlag]).errors.length, "known engine flags remain valid");

const npcFlag = makeEvent("npc_flag", { choices: [{ label: "Set NPC flag", outcomes: [{ text: "Set", effects: { npc: { setFlags: ["bonded"] } } }] }] });
assert(!run([npcFlag]).warnings.some(w => /bonded/.test(w)), "NPC flag writes are kept out of player-flag orphan checks");
const scopedPlayerRead = makeEvent("player_read", { if: ["flag:backer"] });
assert(run([npcFlag, scopedPlayerRead]).errors.some(e => /player flag "backer".*no known writer/.test(e)), "an NPC flag must not satisfy a player flag read");

console.log("✔ Event semantic lint fixtures passed.");
