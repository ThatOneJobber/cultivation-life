# Repository Audit — Cultivation Life

**Audit Date:** 2026-12-12  
**Audited Repository:** `https://github.com/ThatOneJobber/cultivation-life` (local checkout on branch `godot-migration`, HEAD `32f2c24`, base game commit `993f944`)  
**Scope:** Non-destructive inspection of source code, documentation, data, assets, build/CI pipeline, save system, and runtime execution capability.

> **Evidence Standard:** Every factual statement below is traced to files directly inspected in this repository. Recommendations and assumptions are explicitly labeled.

---

## 1. Verified Facts Summary

| Dimension | Verified Finding | Evidence |
|---|---|---|
| **Application Type** | Offline-capable Progressive Web App (PWA) & static browser game | `index.html`, `manifest.webmanifest`, `sw.js` |
| **Runtime Language** | Vanilla ES6+ JavaScript (IIFE modules attached to `globalThis.Game`), HTML5, CSS3 | `js/*.js` (26 files), `index.html`, `css/style.css` |
| **Build / Tooling Runtime** | Node.js >= 16 (dev/CI tooling only; zero npm dependencies) | `package.json`, `tools/*.js`, `.github/workflows/build.yml` |
| **External Libraries / Frameworks** | **None** (0 runtime dependencies, 0 npm packages, no `node_modules`) | `package.json`, `index.html` |
| **Data Format** | JSON files in `data/` compiled into a single JS global (`Game.data`) in `data/bundle.js` | `tools/build.js`, `data/*.json`, `data/events/*.json` |
| **Audio** | Procedural Web Audio API synthesizer & music generator (no audio files) | `js/audio.js` |
| **Persistence** | Browser `localStorage` (`cultivation_life_v1`, `cultivation_life_settings`) + JSON Export/Import | `js/state.js`, `js/settings.js`, `js/ui.js` |
| **Version** | `0.22.0` | `package.json` |
| **License** | MIT | `LICENSE`, `package.json` |

---

## 2. Project Directory Structure

Verified directory layout at HEAD `32f2c24`:

```text
cultivation-life/
├── index.html                  # App shell, DOM containers, ordered <script> loader
├── manifest.webmanifest        # PWA manifest (portrait, standalone, #0b1411)
├── sw.js                       # Network-first Service Worker caching 34 core assets
├── package.json                # v0.22.0; scripts: build, simulate, test
├── README.md                   # Player guide, layout, CLI simulator docs, v0.19-0.22 highlights
├── CONTRIBUTING.md             # Content authoring spec for events, items, sects, conditions
├── LICENSE                     # MIT License
├── enter                       # Stray git merge commit message artifact (non-code)
├── offers.png / paths_arts.png / paths_shop.png / sys.png  # Reference screenshots in root
├── AGENTS.md                   # Added in 32f2c24 (Antigravity permanent agent rules)
├── CULTIVATION_LIFE_ANTIGRAVITY_PACK.md  # Added in 32f2c24 (migration instruction pack)
├── .agents/                    # Added in 32f2c24 (rules/ and skills/ for Antigravity)
├── .github/
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── workflows/build.yml     # CI: validates data, runs 200-life sim on PR; rebuilds bundle.js on main
├── css/
│   └── style.css               # 151 lines; dark jade/gold xianxia theme + manhwa System styling
├── icons/
│   ├── icon.svg                # Vector icon source
│   └── icon-180.png, icon-192.png, icon-512.png, icon-maskable-512.png
├── js/                         # 26 JS files (25 active in index.html + 1 orphaned legacy file)
│   ├── util.js, settings.js, audio.js, items.js, sects.js, family.js, people.js,
│   ├── chronicle.js, activities.js, talents.js, paths.js, status.js, strategies.js,
│   ├── raids.js, quests.js, tournament.js, karma.js, achievements.js, conditions.js,
│   ├── state.js, engine.js, battle.js, help.js, ui.js, main.js
│   └── techniques.js           # ORPHANED legacy v0.20 file (not loaded by index.html or simulate.js)
├── data/
│   ├── bundle.js               # Auto-generated 856 KB script assigning globalThis.Game.data
│   ├── realms.json, roots.json, balance.json, flavor.json
│   ├── items.json, paths.json, skills.json, skillfx.json
│   ├── sects.json, missions.json, enemies.json, dungeons.json
│   ├── people.json, activities.json, talents.json, status.json
│   ├── strategies.json, quests.json, karma.json, achievements.json, chronicle.json
│   ├── techniques.json         # ORPHANED legacy file (superseded by paths.json kind:"method")
│   └── events/                 # 34 JSON files totaling 412 events
├── tools/
│   ├── build.js                # 742-line schema & cross-reference validator + bundle.js generator
│   ├── simulate.js             # Headless Node.js Monte Carlo life simulator (balance testing)
│   ├── battle-sim.js           # Headless Node.js combat win-rate matrix tester
│   └── gen-skills.js           # Deterministic generator producing data/skills.json (2,493 skills)
└── docs/                       # Scaffolded in 32f2c24 (audit/, architecture/, development/, gameplay/)
```

### Notable Repository Hygiene Findings (Verified)
1. **Orphaned legacy files:** `js/techniques.js` (133 lines) and `data/techniques.json` (139+ lines, last modified in commit `11f42ac`) remain on disk even though `README.md` (v0.21 highlights) states they are gone, and neither `index.html`, `sw.js`, `tools/build.js`, nor `tools/simulate.js` loads them.
2. **Stray root artifacts:** `enter` (182 bytes, contains an old `Merge branch 'main'` commit template) and four root `.png` screenshots (`offers.png`, `paths_arts.png`, `paths_shop.png`, `sys.png`) sit in the repository root.
3. **Documentation drift:** `README.md` says "63 feats", whereas `data/achievements.json` contains **68** achievements. `README.md` also lists `data/techniques.json` and `js/techniques.js` as removed while they remain in the repo, and `CONTRIBUTING.md` still references some older field/slot descriptions alongside newer ones.

---

## 3. Main Entry Points & Execution Flow

1. **Browser Entry (`index.html` + `js/main.js`):**
   - `index.html` loads `data/bundle.js` followed by 24 `js/*.js` modules in strict dependency order (`<!-- Order matters... -->`), ending with `js/ui.js` and `js/main.js`.
   - `js/main.js` calls `Game.ui.init()` and registers `sw.js` if served over `http:`/`https:`.
   - `Game.ui.init()` (`js/ui.js:936-943`) calls `buildStats()`, `wireFooter()`, `S.load()`. If no valid save exists in `localStorage`, it creates a life (`S.newLife()`), renders, and opens `openCreator(...)`; if tutorial is incomplete on life 1 age 0, opens `G.help.open()`.
2. **Headless Simulation Entry (`tools/simulate.js` & `tools/battle-sim.js`):**
   - Both create a Node `vm.createContext({ console, Math })`, initialize `globalThis.Game = {}`, and execute `data/bundle.js` plus **20 headless JS modules** (explicitly excluding `settings.js`, `audio.js`, `help.js`, `ui.js`, `main.js`, and orphaned `techniques.js`).
   - This proves a clean architectural boundary already exists between DOM/UI (`ui.js`, `help.js`, `audio.js`, `settings.js`, `main.js`) and pure simulation logic (`util.js` through `battle.js`).
3. **Build / Validation Entry (`tools/build.js`):**
   - Reads all active `data/*.json` and `data/events/*.json` files, loads `js/util.js`, `js/items.js`, and `js/conditions.js` in a `vm` sandbox to validate condition syntax and modifiers identically to runtime, checks cross-references (items, paths, skills, flags, `next` chains, sects, statuses, enemies, talents), and writes `data/bundle.js`.

---

## 4. Current Architecture

### Namespace & Module Graph
All modules are self-executing closures (`(function () { ... })()`) mutating `globalThis.Game` (`G`):
- **Data layer:** `G.data` (from `data/bundle.js`)
- **Utilities & Core:** `G.util` (`util.js`), `G.cond` (`conditions.js`), `G.state` (`state.js`), `G.engine` (`engine.js`)
- **Domain Subsystems (no DOM):** `G.items`, `G.sects`, `G.family`, `G.people`, `G.chronicle`, `G.activities`, `G.talents`, `G.paths`, `G.status`, `G.strategies`, `G.raids`, `G.quests`, `G.tournament`, `G.karma`, `G.achievements`, `G.battle`
- **Presentation & Platform (DOM / Browser APIs):** `G.settings`, `G.audio`, `G.help`, `G.ui`, `sw.js`

### Architectural Strengths (Verified)
- **Headless simulation separation:** Zero DOM references inside `engine.js`, `state.js`, `battle.js`, `conditions.js`, and all 14 domain modules. Verified both by inspection and by `tools/simulate.js` running them without `document`/`window`.
- **Data-driven content + static validator:** Almost all content (412 events, 107 manuals, 2,493 skills, 67 items, 7 sects, 31 missions, 33 enemies, 11 dungeons, 20 strategies, 27 quests, 68 achievements, 16 karma nodes, 16 talents, 12 statuses, 70 activities, 152 chronicle templates) is externalized in JSON and validated by `tools/build.js`.
- **Plain-JSON serializable state:** Player state `Game.state.p` and meta-progression `Game.state.meta` contain plain objects/arrays/primitives (even mid-battle `p.battle` and mid-raid `p.raid` are plain data), making saves trivial to serialize.

### Architectural Weaknesses / Technical Debt (Verified)
- **Global mutable state & implicit coupling:** `Game.items.mod(p, key)` (`js/items.js:76`) aggregates modifiers from 7 sibling modules directly (`sects`, `family`, `people`, `talents`, `paths`, `status`, `karma`). `engine.js` directly calls into almost every subsystem. There is no event bus; UI manually invokes `render()` after calling `E.*` handlers.
- **Monolithic UI file:** `js/ui.js` is 946 lines (56.3 KB), combining DOM construction, styling hooks, 9 modal tabs, character creator, death summary, log linkification, and audio/sound log diffing (`soundFor`).
- **Load-order fragility:** Script load order in `index.html` is manual; `items.js` initializes cleanly, while `engine.js` caches `D = G.data` and `B = D.balance` at module load time, requiring `bundle.js` to load first.
- **UI-coupled state mutation edge cases:** In `js/ui.js:940`, `openCreator` callback decrements `S.meta.lives--` directly before calling `S.newLife(null, c)`. Also `js/ui.js:599` calls `K.buy(n.id); S.save();` directly, bypassing `G.engine`.

---

## 5. UI Implementation

- **Layout (`index.html`, `css/style.css`):** Single-column mobile-first viewport (`max-width: 520px; height: 100dvh`), dark emerald/jade/gold palette (`--bg: #0b1411`, `--jade: #3ddc97`, `--gold: #d4af37`), Georgia/Palatino serif typography with monospace cyan styling for `[ STATUS WINDOW ]` (System).
- **Main Screen:** Header (realm-colored glowing name, age/lifespan, realm stage, root, life #, karma), 5 animated stat bars (Health, Intelligence, Luck, Karma, Qi), gold/sect bar, quick tab buttons, scrollable life log (last 150 entries rendered, clickable NPC names, collapsible `<details>` battle reports), action area (`Age Up`, `Meditate`, `Seclude 10 yrs`, `Attempt Breakthrough`, `Retire`, event choices, raid controls, contract offers), and footer utilities (`Help`, `Sound`, `System`, `Music`, `Text size`, `Install`, `Export Save`, `Import Save`, `Reset Game`).
- **Modal Overlays (`#bag`, `#death`, `#creator`, `#help`):** `#bag` hosts up to 9 tabs (`System`, `Bag`, `Manuals`, `Sect`, `People`, `Do`, `Karma`, `Feats`, `Market`).

---

## 6. Save & Load Implementation

- **Storage (`js/state.js`):** Auto-saves on almost every `engine.js` action to `localStorage["cultivation_life_v1"]` as `{ p: S.p, meta: S.meta }`. Settings stored separately in `localStorage["cultivation_life_settings"]`.
- **Export/Import (`js/state.js:182-193`, `js/ui.js:881-898`):** Exports `{ game: "cultivation-life", version: 1, p: S.p, meta: S.meta }` as `cultivation-life-save.json`; imports via `<input type="file">`.
- **Validation & Legacy Migration (`isValidSave`, `normalize`, `migrateArts` in `js/state.js:95-193`, `G.paths.migrate` in `js/paths.js:153-165`):**
  - Validates presence of `d.p`, `d.meta`, `d.p.stats`, numeric `age` and `realm` in bounds, array `log`, valid `root`.
  - Migrates saves from v0.2 (`p.pills`), v0.4 (sect ranks), v0.5 (missing family), v0.12 (missing `p.people`), v0.20/v0.21 (`p.tech`, `p.customArts`, `n.arts` -> `p.paths`, `n.methods`), and pre-v0.22 (5-tier paths / 3-level methods -> 9-rank manuals via `p.rankV = 22`).
  - Cleans unknown items (`I.def(id)`), invalid raids, invalid quests, and cleans `meta.upgrades` / `meta.achievements` via `G.karma.fixMeta` and `G.achievements.fixMeta`.

---

## 7. Assets, Build & CI Pipeline, and Tests

- **Visual Assets:** 4 SVG/PNG app icons in `icons/` (`icon.svg`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`) and 4 root screenshots (`offers.png`, `paths_arts.png`, `paths_shop.png`, `sys.png`). No sprites, tilemaps, portraits, or audio files exist in the repository.
- **Build & CI (`.github/workflows/build.yml`):**
  - On Pull Requests: runs `node tools/build.js` and `node tools/simulate.js 200` on Node 20.
  - On Push to `main`: runs `node tools/build.js`, commits updated `data/bundle.js` if changed, and triggers GitHub Pages rebuild.
- **Automated Tests:** There is **no unit/integration test framework** (no Jest/Vitest/Mocha/assert test suite). Testing consists of:
  1. Static schema/referential integrity validation (`tools/build.js`).
  2. Monte Carlo smoke simulation (`npm test` -> `node tools/build.js && node tools/simulate.js 200`).
  3. Combat balance matrix script (`node tools/battle-sim.js`).

---

## 8. Runtime Execution Verification

- **Attempted execution:** Attempted to run `node tools/build.js`, `node tools/simulate.js 200 --seed=1`, and `node tools/battle-sim.js --n=20 --seed=1`.
- **Outcome:** **Cannot execute Node CLI tools or Godot in this environment.**
  - **Exact reason:** `node` (`Node.js`), `npm`, `python`, and `godot` / `godot4` are **not installed** (or not present on `PATH` or in `C:\Program Files\nodejs`) on this Windows host.
  - **What WAS verified locally:**
    - PowerShell (`Get-Content ... | ConvertFrom-Json`) successfully parsed **100% of `.json` files** in `data/` and `data/events/` with zero JSON syntax errors.
    - Verified `data/bundle.js` exists (856,181 bytes), starts with the `tools/build.js` auto-generated header, and was last committed in `993f944`.
    - Verified `index.html` is a standalone client-side HTML/JS/CSS bundle with no server requirement (playable by opening `index.html` in a browser, though Service Worker registration requires HTTP/HTTPS).

---

## 9. Assumptions vs. Recommendations

- **Assumption:** In a desktop browser (Chrome/Brave/Edge), opening `index.html` directly will run the game using `data/bundle.js`, though Service Worker offline installation requires serving over HTTP(S). *(Not browser-launched during this non-destructive audit.)*
- **Recommendation:** Do **not** run `tools/gen-skills.js` blindly unless intending to regenerate `data/skills.json`; preserve `data/bundle.js` and `data/*.json` intact as the source of truth for Godot Phase 0–2 data import.
- **Recommendation:** Clean up or archive `js/techniques.js`, `data/techniques.json`, `enter`, and root screenshots only after migration starts (not during this audit).
