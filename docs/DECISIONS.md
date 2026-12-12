# Architectural & Technical Decisions — Cultivation Life

## ADR-001: Preserve Original Web Implementation During Migration
- **Date:** 2026-12-12
- **Decision:** Keep `index.html`, `js/`, `css/`, `tools/`, and `data/` intact alongside the Godot 4 project (`project.godot`, `scenes/`, `scripts/`, `tests/`) until Phase 3 parity is verified.
- **Rationale:** Satisfies `AGENTS.md` Project Protection #6 and keeps `node tools/simulate.js` available as a live reference oracle.

## ADR-002: Exclude Orphaned Legacy Technique Files in `ContentRegistry`
- **Date:** 2026-12-12
- **Decision:** `ContentRegistry` explicitly excludes `data/techniques.json` and `data/events/techniques.json`, loading the 33 active event files (`407` active events).
- **Rationale:** `data/events/techniques.json` contains 5 stale events using the obsolete `"learn"` effect whose IDs duplicate `data/events/methods.json` and cause `node tools/build.js` to fail with 17 errors. Legacy `p.tech` saves are still supported via `SaveMigrator`.

## ADR-003: Shared `JsonHelper` Integer Normalization & `preload()` Over Global Class Cache Reliance
- **Date:** 2026-12-12
- **Decision:** Normalize whole-number floats from `JSON.parse()` into `int` via `JsonHelper.normalize_numbers()`, and reference core helper scripts via `preload()` / path `extends` in addition to `class_name`.
- **Rationale:** Prevents Godot float-vs-int index/equality mismatches and guarantees headless `--script` test execution works even on a clean checkout with no `.godot/` class cache.

## ADR-004: Atomic Save Writes with Rolling `.bak` and v1 Web Save Migration
- **Date:** 2026-12-12
- **Decision:** `SaveManager` writes `slot_0.tmp`, parses and validates it before rotating `slot_0.json → slot_0.bak`, and falls back to `.bak` on corruption. `SaveMigrator` handles v1 web JSON imports (`p.tech`, `p.pills`, dangling `__battle__`/`__raid__`/`__offers__`).
- **Rationale:** Protects mobile/desktop saves against mid-write crashes and lets existing web players import their saves.

## ADR-005: Phase 5 Unified Hybrid Combat Notes (Pre-Registered for Phase 5 Design)
- **Date:** 2026-12-12 (Approved with Phase 0 authorization)
- **Decisions for Phase 5 Planning:**
  1. `turn_seconds: 2.0` in `data/combat_rules.json` is an initial tunable baseline, not a fixed constant.
  2. `data/combat_rules.json` rider entries must explicitly disambiguate edge semantics (e.g., `turnMax: 1` one-shot vs. per-tick vs. first-eligible window).
  3. `RealTimeCombatController` must support a headless scripted input stream so `tests/integration/combat_parity.gd` can run lockstep parity tests without a live player.
