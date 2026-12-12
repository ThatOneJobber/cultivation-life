# Known Issues — Cultivation Life

| ID | Area | Severity | Description | Status / Plan |
|---|---|---|---|---|
| **KI-01** | Legacy Web Tooling | Low | `node tools/build.js` exits with 17 errors because it globs orphaned `data/events/techniques.json` (which duplicates 5 IDs from `data/events/methods.json` and uses obsolete `"learn"`). `data/bundle.js` (`407` events) and `node tools/simulate.js` work normally. | Godot `ContentRegistry` excludes `data/events/techniques.json`. Legacy files kept untouched until post-Phase 3 archive/cleanup. |
| **KI-02** | Windows Console Wrapper | Info | Running `Godot_v4.8-stable_win64_console.exe` fails because the sibling binary is named `godot.exe` rather than `Godot_v4.8-stable_win64.exe`. Running `godot --headless ... --log-file <path>` works reliably. | Documented in `docs/TESTING.md`. |
| **KI-03** | Phase 0 Gameplay Scope | Info | `LifeSimulation` scene (`scenes/life_simulation/life_simulation.tscn`) is a Phase 0 navigation & yearly-tick shell; character creator, stats bars, events, cultivation, and tabs are scheduled for Phases 1–3. | Intentional per phased roadmap. |
| **KI-04** | Android Export Templates | Info | Local Windows Godot `4.8.stable` headless & boot checks passed; Android `.apk`/`.aab` export templates and on-device touch testing have not yet been executed. | Scheduled for verification before Phase 10 mobile QA. |
