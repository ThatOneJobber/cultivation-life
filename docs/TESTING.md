# Testing Guide & Verification Log — Cultivation Life

**Maintained per:** `CULTIVATION_LIFE_ANTIGRAVITY_PACK.md` Part 9 & `.agents/rules/testing-standards.md`

---

## 1. Verified Local Toolchain

| Tool | Verified Version | Status | Notes |
|---|---|---|---|
| **Godot Engine** | `4.8.stable.official.6b1d9928d` | Available on `PATH` | Target runtime for Godot migration (`godot --version`) |
| **Node.js** | `v26.15.0` | Available on `PATH` | Runs legacy baseline simulator (`node --version`) |

---

## 2. Legacy Web Baseline Commands

- **Life Balance Simulator (working):**
  ```powershell
  node tools/simulate.js 200 --seed=1
  ```
  Executes `data/bundle.js` + 20 headless JS modules in a Node `vm` and prints realm distribution, death causes, event coverage, sect stats, and achievement unlocks.

- **Combat Matrix Simulator (working via `data/bundle.js`):**
  ```powershell
  node tools/battle-sim.js --n=300 --seed=1
  ```

- **Data Bundle Builder (`node tools/build.js`) — Known Legacy Issue:**
  Currently exits with code `1` (`17` errors) without modifying `data/bundle.js` because `tools/build.js` scans all `data/events/*.json` files and collides with the orphaned legacy file `data/events/techniques.json` (5 old events whose IDs `scripture_pavilion`, `wandering_master`, `ancient_library`, `thunder_peak`, `phoenix_feather` were moved to `data/events/methods.json` and whose `"learn"` effect was replaced by `"learnPath"`). Until Phase 0 cleans/archives orphaned legacy files, `data/bundle.js` (`407` active events) remains the active runtime baseline for `tools/simulate.js`.

---

## 3. Target Godot Test Structure (Pre-Phase 0 Plan)

- `tests/unit/` — Condition DSL, modifier caps, cultivation/breakthrough math, genetics, riders, `ContentRegistry` validation
- `tests/integration/` — Multi-system flows (character creation → cultivation → breakthrough → save/load; Phase 5 `combat_parity.gd`)
- `tests/simulation/` — Headless GDScript Monte Carlo balance simulator (`balance_sim.gd`)
- `tests/save_compatibility/` — Web `version: 1` save import + Godot `save_version: 2` round-trip tests

---

## 4. Verification Log

### 2026-12-12 — Pre-Phase 0 Environment & Baseline Check
- `godot --version` → `4.8.stable.official.6b1d9928d` (**PASS**)
- `node --version` → `v26.15.0` (**PASS**)
- `node tools/simulate.js 50 --seed=1` → Exited `0`. Avg age at death `105.4`, avg events/life `104.4`, `Events seen: 362/407`, `Achievements unlocked: 48/68` (**PASS**)
- `node tools/build.js` → Exited `1` (`17` errors, all in orphaned `data/events/techniques.json`; `bundle.js was NOT updated`) (**KNOWN LEGACY ISSUE**)
