# Migration Strategy — Cultivation Life (Web/JS → Godot 4/GDScript)

**Audit Date:** 2026-12-12  
**Guiding Principle:** Preserve the original game's life-simulator identity, data-driven content, and balance while refactoring into the modular Godot 4 architecture defined in `CULTIVATION_LIFE_ANTIGRAVITY_PACK.md` Part 4–5 and `.agents/rules/`.

---

## 1. Strategic Architecture Alignment

The existing JS codebase already separates headless simulation (`js/engine.js` + 18 modules) from presentation (`js/ui.js`, `js/audio.js`, `js/help.js`). The migration should **preserve this separation** while fixing three architectural flaws in the JS version:
1. Replace direct cross-module calls (`G.items.mod` calling 7 modules, `engine.js` calling `ui`-level concepts via log strings) with `EventBus` signals + registered modifier/effect providers.
2. Replace direct UI-to-State mutations (`ui.js:940` `S.meta.lives--`, `ui.js:599` `K.buy()`) with the mandatory command flow:
   `Player Input → Gameplay Command → System Validation → State Update → Events → UI Refresh → Save`.
3. Keep the original web game (`index.html`, `js/`, `css/`, `data/`) intact and playable during migration (`AGENTS.md` rule 6: "Do not overwrite the original implementation during migration").

---

## 2. Feature Classification

### 2.1 Reuse Directly (Data Assets)
- All active JSON content under `data/` (`realms.json`, `roots.json`, `balance.json`, `flavor.json`, `items.json`, `paths.json`, `skills.json`, `skillfx.json`, `sects.json`, `missions.json`, `enemies.json`, `dungeons.json`, `people.json`, `activities.json`, `talents.json`, `status.json`, `strategies.json`, `quests.json`, `karma.json`, `achievements.json`, `chronicle.json`, and 34 `data/events/*.json` files).
- **Important:** `ContentRegistry` loads these JSON files directly so there is one shared content source until Godot-only extensions (locations, portraits, real-time combat stats) are layered on as additive fields or companion JSON/Resources.

### 2.2 Port to GDScript (Core Life-Sim Parity)
- `ConditionEvaluator` (`js/conditions.js`) and `ModifierAggregator` (`js/items.js:mod`)
- `TimeManager` & yearly tick pipeline (`js/engine.js:advanceYear`, `seclude`, `ageUp`)
- `CultivationSystem` & `BreakthroughSystem` (`js/engine.js`, `js/paths.js`)
- `EventResolver` (`js/engine.js` event pool, outcome resolution, and all 30+ effect keys)
- `CharacterGenerator` & `FamilySystem` (`js/state.js`, `js/family.js`)
- `PeopleSystem` & `SectSystem` & `TournamentSystem` (`js/people.js`, `js/sects.js`, `js/tournament.js`)
- `InventorySystem`, `StatusSystem`, `TalentSystem`, `ActivitySystem`, `QuestSystem`, `KarmaSystem`, `AchievementSystem`, `WorldSimulator` (`js/chronicle.js`)
- `AutoBattleEngine` (`js/battle.js` + `js/strategies.js`) — retained initially for parity on event/mission/raid battles until Phase 5 real-time combat replaces or optionally coexists with it.

### 2.3 Redesign for Godot 4 & Target RPG Vision
- **UI & Presentation (`js/ui.js`, `css/style.css`, `js/help.js`):** Rebuild as responsive Control-node scenes (`MainMenu`, `CharacterCreation`, `LifeSimulationHUD`, `Bag/Market`, `Manuals`, `Sect`, `People`, `System`, `Karma`, `Death/Legacy`) styled in the illustrated xianxia visual direction (jade, parchment, dark wood, restrained gold; touch-first without hover reliance).
- **Combat (`js/battle.js` → Phase 5):** Redesign from auto-resolved log-only turn combat into a real-time 2D arena with health/qi, basic attacks, 3+ cultivation abilities, dodge, cooldowns, enemy AI, and status effects — while translating the 29 `skillfx.json` riders and 20 `strategies.json` into real-time equivalents or offering an optional auto-battle mode for minor/background encounters.
- **Dungeons & Exploration (`js/raids.js` → Phase 4/5):** Evolve text-only dungeon runs and `Do` wilderness activities into navigable 2D/2.5D locations (starting village, forest, mountain, town, sect) while keeping quick-menu actions where life-sim pacing calls for them.
- **Audio (`js/audio.js` → Phase 10):** Replace Web Audio oscillator synthesis with Godot `AudioStreamPlayer` SFX/music assets (can initially render simple procedural WAV/AudioStreamGenerator tones if assets are pending).

### 2.4 Postpone to Later Phases (Per Part 5 Roadmap)
- Real-time 2D movement & region exploration → **Phase 4**
- Real-time combat arena → **Phase 5**
- Alchemy / Forging / Crafting recipes & materials → **Phase 6** (existing `refineItem` gold refining is Phase 1/6 depending on scope, keep refining early or in Phase 6)
- Deep sect politics & faction relations → **Phase 7**
- Full NPC schedules, NPC-to-NPC relationships, persistent world history → **Phase 8**
- Multi-life legacy halls & previous-life memory events → **Phase 9** (basic heir continuation & karma tree must already work in Phase 1 / Phase 9 parity)
- Translations, full art/portraits, sound, Android release optimization → **Phase 10**

---

## 3. Save Compatibility Strategy

### Current Web Save Structure (`js/state.js:115, 182`)
- Auto-save: `{ p: <PlayerDict>, meta: <MetaDict> }`
- Export save: `{ game: "cultivation-life", version: 1, p: <PlayerDict>, meta: <MetaDict> }`
- Key quirks in `p`: mixes `paths` (array of `{id, origin, years, tier, picks, pending}`), `flags` (map of `flag -> age`), `people` (array), `partner` (object or null), `children` (array), `log` (unbounded array in save, UI slices last 150), and `pending` (`"__battle__"`, `"__raid__"`, `"__offers__"`, or event id).

### Target Godot `SaveManager` Plan
1. **Envelope (`save_version: 2`+):** Wrap saves in `{ "game": "cultivation-life", "save_version": 2, "engine": "godot4", "timestamp": ..., "meta": {...}, "player": {...}, "world": {...} }`.
2. **Legacy Web Save Importer (v1 → v2):** Provide a dedicated `SaveMigrator` that detects web export format (`version == 1` with `p` and `meta`), normalizes old fields (including `p.tech` pre-v0.21 if present), maps `p` into the Godot `GameState` schema, and saves as v2 without mutating the original JSON file.
3. **Rolling Backups & Atomic Writes:** Write to `user://saves/slot_0.tmp` then rename/rotate to `slot_0.json` + `slot_0.bak` so crashes on Android never corrupt saves.
4. **Validation:** Validate required keys, types, realm/root bounds, and filter unknown IDs safely (mirroring `normalize()` and `isValidSave()` in `js/state.js:132-179`).

---

## 4. External Dependencies to Replace

There are **zero third-party/npm dependencies** in `cultivation-life`. Only browser/Node platform APIs require replacement:

| Browser / Node API | Current Usage | Godot 4 Replacement |
|---|---|---|
| DOM / HTML / CSS | `index.html`, `css/style.css`, `js/ui.js`, `js/help.js` | Godot `Control` scenes & `Theme` resources |
| `localStorage` | `js/state.js`, `js/settings.js` | `FileAccess` (`user://saves/`), `ConfigFile` (`user://settings.cfg`) |
| `<input type="file">` / `Blob` download | Export/Import Save (`js/ui.js:873-898`) | `FileDialog` (Desktop) + Android scoped storage / clipboard JSON fallback |
| Web Audio API (`AudioContext`) | `js/audio.js` | `AudioStreamPlayer` + `AudioServer` buses (`Master`, `SFX`, `Music`) |
| Service Worker / PWA | `sw.js`, `manifest.webmanifest` | Native Godot Windows/Linux/Android exports (offline by default) |
| Node `vm` + CLI scripts | `tools/build.js`, `tools/simulate.js`, `tools/battle-sim.js` | GDScript `ContentValidator`, GUT / Godot headless `--script` simulation runner |

---

## 5. Recommended Implementation Sequence

1. **Phase 0 (Foundation):** Establish `project.godot`, directory layout (`scenes/`, `scripts/`, `data/`, `assets/`, `tests/`), `GameManager`, `GameState`, `TimeManager`, `EventBus`, `SaveManager`, `ContentRegistry`, and main menu. Keep original web files untouched in root (or clearly isolated) until parity is verified.
2. **Phase 1 (Life-Sim Core):** Port `ConditionEvaluator`, `ModifierAggregator`, `CharacterGenerator`, `EventResolver`, `FamilySystem`, `PeopleSystem` (basic), `ActivitySystem`, `KarmaSystem`, `AchievementSystem`, and the main life-sim HUD to reach 1:1 core life-loop parity.
3. **Phase 2 (Cultivation):** Port `CultivationSystem` (`paths.js` 9-rank manuals, skills, tribulations, ethos, evolution, hybrids) and `BreakthroughSystem` (`balance.json` formulas + toxin).
4. **Phase 3 (Events, Relationships & Sects Parity):** Port remaining people/social actions, `QuestSystem`, `Chronicle`/`WorldSimulator`, `StatusSystem`, `TalentSystem`, and tournament/sect foundations. Run headless Godot balance simulations matching `tools/simulate.js` benchmarks (target ~12% reaching Void Refinement / realm 6+ under bot baseline).
5. **Phases 4–10 (RPG Expansion):** Layer 2D world map & exploration (Phase 4), real-time combat (Phase 5), crafting/alchemy (Phase 6), sect politics (Phase 7), living NPC world simulation (Phase 8), deep legacy/reincarnation (Phase 9), and visual/audio polish + Android/PC QA (Phase 10).
