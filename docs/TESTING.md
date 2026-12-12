# Testing Guide & Verification Log — Cultivation Life

**Maintained per:** `CULTIVATION_LIFE_ANTIGRAVITY_PACK.md` Part 9 & `.agents/rules/testing-standards.md`

---

## 1. Verified Local Toolchain

| Tool | Verified Version | Status | Notes |
|---|---|---|---|
| **Godot Engine** | `4.8.stable.official.6b1d9928d` | Available on `PATH` | Target runtime (`godot --version`) |
| **Node.js** | `v26.15.0` | Available on `PATH` | Runs legacy baseline simulator (`node --version`) |

---

## 2. Running Automated Tests

### Godot Headless Test Suite (Phase 0+)
```powershell
Start-Process -FilePath "godot" -ArgumentList "--headless","--path",".","--script","tests/test_runner.gd","--log-file","tests/test_run.log" -Wait -PassThru
Get-Content "tests/test_run.log"
```
*(Note: `--log-file` is used on Windows because `godot.exe` is a GUI subsystem executable and `Godot_v4.8-stable_win64_console.exe` expects `Godot_v4.8-stable_win64.exe`.)*

### Godot Headless Boot Check
```powershell
Start-Process -FilePath "godot" -ArgumentList "--headless","--path",".","--quit-after","5","--log-file","tests/boot_run.log" -Wait -PassThru
Get-Content "tests/boot_run.log"
```

### Legacy Web Baseline Simulator
```powershell
node tools/simulate.js 50 --seed=1
node tools/battle-sim.js --n=300 --seed=1
```
*(Note: `node tools/build.js` currently fails with 17 errors due to orphaned `data/events/techniques.json`; `data/bundle.js` remains intact.)*

---

## 3. Target Godot Test Structure

- `tests/unit/` — `test_content_registry.gd`, `test_time_manager.gd` (Condition DSL, modifiers, formulas in Phase 1+)
- `tests/save_compatibility/` — `test_save_manager.gd` (atomic v2 round-trip, `.bak` fallback, corrupt rejection, web v1 import)
- `tests/integration/` — `test_phase0_boot.gd` (Phase 5 `combat_parity.gd` planned)
- `tests/simulation/` — Headless GDScript Monte Carlo balance simulator (`balance_sim.gd`, Phase 1–3)

---

## 4. Verification Log

### 2026-12-12 — Phase 0 Migration Foundation Verification
- **Godot Headless Boot (`godot --headless --path . --quit-after 5`):** Exit `0`, zero script/parse/runtime errors. (**PASS**)
- **Godot Headless Test Runner (`tests/test_runner.gd`):** Exit `0`, **4/4 suites passed (98 assertions)**:
  - `res://tests/unit/test_content_registry.gd` — **PASS** (`24` assertions: 21 root JSONs, 33 active event files, 407 events, 107 manuals, 2,493 skills, integer normalization, excluded orphaned `techniques.json`)
  - `res://tests/unit/test_time_manager.gd` — **PASS** (`18` assertions: yearly ticks, budget resets, `EventBus` signals, pending/dead/listener-cancel guards)
  - `res://tests/save_compatibility/test_save_manager.gd` — **PASS** (`39` assertions: atomic v2 save/load, `.bak` recovery, invalid JSON & future-version rejection, malformed nested field sanitization, persisted `meta` preservation on New Life, web v1 `p.tech`/`p.pills`/`__battle__` migration)
  - `res://tests/integration/test_phase0_boot.gd` — **PASS** (`17` assertions: `GameManager` lifecycle, save preview, reload, scene load/instantiate for `boot.tscn`, `main_menu.tscn`, `life_simulation.tscn`)
- **Legacy Web Baseline (`node tools/simulate.js 50 --seed=1`):** Exit `0` (unchanged, `Events seen: 362/407`, `Achievements unlocked: 48/68`). (**PASS**)
