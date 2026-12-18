#!/usr/bin/env node
/* Golden-master check for the seeded balance simulation output. */
"use strict";
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const SNAPSHOT = path.join(__dirname, "fixtures", "simulate-200-seed-5.txt");
const command = process.execPath;
const args = [path.join(__dirname, "simulate.js"), "200", "--seed=5"];

let actual;
try {
  actual = execFileSync(command, args, { cwd: ROOT, maxBuffer: 8 * 1024 * 1024 });
} catch (err) {
  process.stderr.write(err.stdout || "");
  process.stderr.write(err.stderr || "");
  console.error("Simulation failed with exit code " + err.status);
  process.exit(err.status || 1);
}

if (process.argv.includes("--record")) {
  fs.mkdirSync(path.dirname(SNAPSHOT), { recursive: true });
  fs.writeFileSync(SNAPSHOT, actual);
  console.log("Recorded " + path.relative(ROOT, SNAPSHOT));
  process.exit(0);
}

if (!fs.existsSync(SNAPSHOT)) {
  console.error("Missing golden master: " + path.relative(ROOT, SNAPSHOT));
  console.error("Review the current output, then run: node tools/check-determinism.js --record");
  process.exit(1);
}

const expected = fs.readFileSync(SNAPSHOT);
if (!actual.equals(expected)) {
  const oldLines = expected.toString("utf8").split("\n");
  const newLines = actual.toString("utf8").split("\n");
  let i = 0;
  while (i < oldLines.length && i < newLines.length && oldLines[i] === newLines[i]) i++;
  console.error("Golden master mismatch at line " + (i + 1) + ".");
  console.error("Expected: " + (oldLines[i] === undefined ? "<end of output>" : oldLines[i]));
  console.error("Actual:   " + (newLines[i] === undefined ? "<end of output>" : newLines[i]));
  console.error("If this change is intentional, review it and run: node tools/check-determinism.js --record");
  process.exit(1);
}

console.log("✔ Seeded simulation matches golden master (200 lives, seed 5).");
