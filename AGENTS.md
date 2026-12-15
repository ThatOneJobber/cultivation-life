# AGENTS.md: Cultivation Life

An open-source (MIT), non-monetised, BitLife-inspired text life simulator set in a xianxia (cultivation) world. It runs in the browser with **no build step**. Read `README.md` for the feature list and `@CONTRIBUTING.md` for every data format before changing anything.

## Hard rules

1. **`index.html` must keep working by double-click** (file://). No bundlers, modules, frameworks, npm runtime dependencies or network calls at runtime.
2. **Game data lives in `data/**/*.json`.** `node tools/build.js` validates it and writes `data/bundle.js`. Run it after every data or schema change. It exits non-zero on error and then does not update the bundle. Never edit `data/bundle.js` by hand.
3. **The engine is DOM-free.** All files except `js/ui.js`, `js/main.js`, `js/audio.js`, `js/help.js`, `js/sprites.js` and `js/scene.js` must load under Node `vm` (the tools and tests do this; `sprites.js` and `scene.js` must NOT be loaded by Node tools or `tools/build.js`). Do not touch `document`/`window` outside the UI files.
4. Plain JavaScript, IIFEs, everything hangs off the global `Game` namespace (`Game.paths`, `Game.battle`, ...). Do not introduce modules.
5. Saves are in localStorage (`cultivation_life_v1`). **Old saves must keep loading.** Any state shape change needs a migration in `js/state.js` `normalize()` (see `G.paths.migrate` for an example) and a test with an old save.
6. The user publishes by manually uploading files through the GitHub web UI. Because uploads cannot delete files, **say explicitly which files must be deleted** when you remove or rename one. Do not leave stray files (screenshots, scratch scripts) in the project root.

## Layout

- Script order is defined in `index.html` and must be mirrored in `sw.js` (`CORE`), `tools/simulate.js` and `tools/battle-sim.js` (DOM-free files only) when you add a file: `data/bundle.js, util, settings, audio, items, sects, family, characters, people, chronicle, activities, talents, paths, status, strategies, raids, quests, tournament, school, karma, achievements, stats, conditions, state, engine, battle, help, sprites, scene, ui, main`.
- `js/engine.js`: turn flow, event choice resolution, `applyEffects`, exposed actions (`G.engine`).
- `js/state.js`: new life, save/load, `normalize()` migrations.
- `js/paths.js`: cultivation manuals (see below). `js/battle.js`: automatic battles, skill riders. `js/people.js`: NPCs and the tournament cast. `js/tournament.js`: contracts and the bracket. `js/sects.js`, `js/family.js`, `js/chronicle.js` (yearly flavour notes), `js/raids.js`, `js/strategies.js`, `js/conditions.js`.
- `data/events/*.json`: events. `data/paths.json` (manuals), `data/skills.json` (their skills), `data/skillfx.json` (effect list), `data/balance.json`, `data/chronicle.json`, and so on.
- Tools: `tools/build.js`, `tools/simulate.js` (bot plays N lives and prints balance stats), `tools/battle-sim.js`, `tools/gen-skills.js` (regenerates `data/skills.json` and **overwrites hand edits**).

## Design decisions (do not undo without being asked)

- **Cultivation manuals are the only cultivation system.** The old "arts"/"techniques" system is gone. In UI text always say "cultivation manual(s)" or "manual(s)", never "method" or "art". Internal data still uses `kind: "method"` (lesser manual), `base`, `evolved`, `hybrid`, `common` (a sect's personal manual) and the effects `learnPath`/`forgetPath`.
- A life allows **three manuals in total** (`config.maxPaths`). Every manual counts, a sect's personal one too, and `pathsEver` counts those already taken up.
- Every manual has **nine ranks** (Initiate to Transcendent) set by years of practice and realm. **Each rank offers three skills and the player chooses one** (two at ranks 6 and 9). Great manuals face a tribulation at ranks 3, 5, 7 and 9.
- **Skills must have real, distinct battle effects**, built from the riders in `data/skillfx.json` and `js/battle.js` (`R` table). A new effect needs: the entry in `skillfx.json`, a rider in `R`, handling in `strike`/`afterHit`/`applySupport`/`tick`, AI use in `usefulNow`, and a mention in the docs.
- On joining a sect the elders lay out 3 or 4 manuals (personal ones and library ones). The player takes one or **none**, to keep a place free for something better.
- The age-18 tournament has a random number of rounds (3 to 5) with a persistent cast (rich kid, bully, friend, crush, prodigy) who stay in the player's life. Scenes are events named `tf_<role>_a/_b`, interludes `ti_*`.
- Battles are always automatic (`G.battle.start(p, spec)`, then `auto`).
- Tone: grounded xianxia flavour, concise English text, no cursing. Keep user-visible text clear and consistent with the existing events.

## Before you finish any change

1. `node tools/build.js` passes with no problems.
2. `node tools/simulate.js 200 --seed=5` runs without errors, and the headline numbers (average age at death, share reaching realm 6+, lives with a manual) have not moved unexpectedly. Mention balance changes.
3. If you touched battles: `node tools/battle-sim.js`.
4. Open `index.html` in a browser (or Playwright) and check the screen you changed for console errors.
5. Update `README.md`, `CONTRIBUTING.md` and `js/help.js` when behaviour or data formats change, and bump `package.json`.
6. Report which files changed and which must be deleted.
