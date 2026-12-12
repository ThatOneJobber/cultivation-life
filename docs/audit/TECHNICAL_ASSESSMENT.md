# Technical Assessment — Migration to Godot 4 (GDScript)

**Audit Date:** 2026-12-12  
**Target Stack (from Project Rules & Pack):** Godot 4.x, GDScript, 2D + selective 2.5D, Control-node UI, JSON/Godot Resources, Versioned Offline Saves, Android & PC.

---

## 1. Evaluation of Migration Approaches

| Approach | Applicability to `cultivation-life` | Cost | Risks | Verdict |
|---|---|---|---|---|
| **A. Reuse JS directly** | **Not viable as Godot core.** Godot 4 has no built-in JS runtime; running JS inside Godot would require a WebView wrapper or embedding V8/QuickJS via GDExtension, violating `.agents/rules/godot-architecture.md` ("Do not introduce C#, GDNative plugins, or third-party runtimes without explicit approval") and blocking native 2D RPG exploration/combat. | High integration complexity | Violates architecture rules; breaks offline/mobile performance and Godot node integration | **REJECT** (except keeping original web game untouched in Git history / archive) |
| **B. Separate JS Simulation Library** | **Not viable for GDScript target,** though useful conceptually because `js/*.js` is already headless! Keeping simulation in JS would force IPC serialization on every action/frame and duplicate types. | Medium-high (bridge layer) | Same runtime barrier as Approach A; cannot use Godot `Resource` / signals natively | **REJECT as runtime; USE existing headless JS as reference oracle for parity testing** |
| **C. Direct 1:1 Port to GDScript** | **Viable for pure data & stateless rule evaluators** (`ConditionEvaluator`, `ModifierAggregator`, `PathRules`, `BattleCalculator`, `TournamentScout`, `FamilyGenetics`, `KarmaTree`, `QuestTracker`). The existing JS modules are small (14–704 lines), single-paradigm, and free of DOM/npm dependencies. | Low–Medium | Direct 1:1 port of `engine.js` and `ui.js` *without* decoupling would carry over tight coupling and lack of `EventBus`/command boundaries | **ADOPT for domain rules & formulas** |
| **D. Replace with New Godot Implementation** | **Required for UI, Audio, Storage, Exploration, and Real-Time Combat.** DOM/CSS (`ui.js`, `style.css`), Web Audio (`audio.js`), `localStorage` (`state.js`), PWA (`sw.js`), and menu-only raids/battles must be replaced with Godot Control scenes, `AudioStreamPlayer`, `SaveManager`, 2D world scenes, and real-time combat scenes. | Medium–High | Risk of drifting from original balance/identity if not anchored to existing JSON data & simulator targets | **ADOPT for presentation, platform, & new RPG layers** |

---

## 2. Component-by-Component Technical Disposition

| Source File(s) | Lines | Recommended Strategy | Effort | Key Technical Notes |
|---|---|---|---|---|
| `data/*.json`, `data/events/*.json` | ~850 KB raw | **Reuse Directly (JSON)** | Low | Validated schemas; Godot `FileAccess` + `JSON.parse_string()` loads directly into `ContentRegistry`. Avoid duplicating 2,493 skills or 412 events by hand. |
| `data/bundle.js` | 856 KB | **Replace** | Trivial | Browser-only global wrapper; Godot reads `data/*.json` directly via `ContentRegistry`. |
| `js/conditions.js` | 156 | **Convert to GDScript** | Low | Regex + switch evaluator; clean `RefCounted` class (`ConditionEvaluator`). |
| `js/util.js` | 14 | **Convert / Replace** | Trivial | Use Godot `RandomNumberGenerator` instance (seedable for deterministic tests!). |
| `js/items.js` | 117 | **Convert + Decouple** | Low | Port slot/refining/set/rating math; replace 7 hard-coded module calls in `mod()` with registered modifier providers or `ModifierAggregator`. |
| `js/paths.js` | 305 | **Convert to GDScript** | Medium | Port 9-rank progression, skill picks, tribulations, ethos, evolution, hybrids, `makeCommon`. |
| `js/sects.js` | 125 | **Convert to GDScript** | Low | Port auditions, ranks, stipends, board/duty generation, promotion trials. |
| `js/family.js` | 125 | **Convert to GDScript** | Low | Port partner genetics, child blending, yearly aging, heir legacy export. |
| `js/people.js` | 386 | **Convert + Expand** | Medium | Port NPC templates, token substitution `{name}/{he}/{rich}`, social actions, sect roster. Expand in Phase 8 for schedules/locations. |
| `js/tournament.js` | 203 | **Convert to GDScript** | Low–Med | Port age-18 bracket step machine, recruiter `scout()`, contracts, renegotiation. |
| `js/talents.js`, `js/status.js`, `js/quests.js`, `js/karma.js`, `js/achievements.js`, `js/activities.js`, `js/chronicle.js` | 37–153 each | **Convert to GDScript** | Low each | Self-contained data-driven rule modules; clean 1-to-1 GDScript ports under `scripts/systems/`. |
| `js/raids.js` | 153 | **Port, then Expand** | Medium | Port quick-delve raid state machine for parity; later integrate with Phase 4 exploration dungeons. |
| `js/strategies.js` | 74 | **Port / Adapt** | Low–Med | Conditions (`turnMax`, `hpBelow`) map cleanly to turn-based/auto-battle; real-time combat (Phase 5) will need time-based equivalents or dual mapping. |
| `js/battle.js` | 459 | **Convert as Auto-Battle + Replace for Real-Time** | High | Keep `skillOf` + 29 riders for auto-resolve/sim parity & enemy skill definitions; build new Godot node-based real-time combat in Phase 5. |
| `js/engine.js` | 704 | **Refactor & Convert** | High | Split into `TimeManager`, `EventResolver`, `CultivationSystem`, `BreakthroughSystem`, `CommandDispatcher`, and `EventBus` signals. |
| `js/state.js` | 200 | **Split & Convert** | Medium | Split into `GameState` (runtime state), `SaveManager` (`user://` versioned JSON + backups + v1 web save importer), and `CharacterGenerator`. |
| `js/ui.js`, `js/help.js`, `css/style.css`, `index.html` | ~1,170 | **Replace with Godot Scenes** | High | Rebuild using Godot `Control` nodes, custom `Theme` (jade/parchment/dark wood/gold), touch-friendly buttons, and responsive mobile layout. |
| `js/audio.js`, `js/settings.js` | 99 | **Replace with Godot Services** | Low–Med | Replace Web Audio synth with Godot `AudioServer` / `AudioStreamPlayer` (procedural or asset-backed) and `ConfigFile` settings. |
| `sw.js`, `manifest.webmanifest` | 43 | **Replace (Native Exports)** | Low | Godot native PC and Android `.apk`/`.aab` exports are inherently offline; PWA files are not needed in Godot build. |
| `tools/build.js`, `tools/simulate.js`, `tools/battle-sim.js` | 430+ | **Port to GDScript Test/CLI** | Medium | Port data validation to `ContentRegistry` self-check + headless Godot unit/simulation tests (`tests/simulation/`). Keep `tools/*.js` intact for validating shared JSON during transition if Node is available in CI. |
| `js/techniques.js`, `data/techniques.json` | 272+ | **Do Not Port (Orphaned)** | None | Superseded in v0.21; only preserve `p.tech -> p.paths` save migration if importing pre-v0.21 web saves. |

---

## 3. Godot 4 & Mobile Compatibility Assessment

1. **JSON Compatibility:** All 21 root JSON files and 34 event files are standard UTF-8 JSON without comments or trailing commas (verified via PowerShell `ConvertFrom-Json`). Godot 4's `JSON.parse_string()` parses them natively. Note one minor quirk: JSON numbers parse as `float` in GDScript unless explicitly cast with `int()` where integer keys/indices are required (e.g., `realm`, `minRealm`, `tier`, `price`).
2. **Android & Touch UX:** The current web CSS already targets a narrow portrait mobile layout (`max-width: 520px`, `13px+` padded buttons). Porting to Godot `Control` containers with minimum `48dp` touch targets, `ScrollContainer` touch drag, and `SafeArea` / `DisplayServer` notch handling is straightforward, though `hover` tooltips (`b.title = ...` in `js/ui.js:65, 688`) must be replaced with tap-to-inspect or inline descriptions on touchscreens.
3. **Performance:** The original simulation runs only on discrete player commands (`ageUp`, `seclude`, `choose`, `doMission`, etc.) — zero per-frame simulation. Preserving this event-driven/turn-tick model in Godot guarantees minimal battery/CPU usage on Android for life-sim systems, reserving `_physics_process` strictly for Phase 4 movement and Phase 5 real-time combat.
4. **Offline-First:** Zero network calls exist in `js/*.js` (only Service Worker registration in `main.js`). Godot offline-first requirement is naturally satisfied.
