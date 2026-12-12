# Cultivation Life — Complete Godot 4 Migration Plan

**Status:** PROPOSED — Awaiting Approval (No implementation started; original web repository untouched)  
**Target Engine & Language:** Godot 4.x / GDScript (2D + selective 2.5D, Control-node UI, Offline-first, Android + PC)  
**Baseline Audited:** `ThatOneJobber/cultivation-life` v0.22.0 (`993f944` + setup `32f2c24`)  
**Audit Evidence:** [REPOSITORY_AUDIT.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/REPOSITORY_AUDIT.md), [EXISTING_FEATURES.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/EXISTING_FEATURES.md), [GAMEPLAY_SYSTEMS_MAP.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/GAMEPLAY_SYSTEMS_MAP.md), [TECHNICAL_ASSESSMENT.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/TECHNICAL_ASSESSMENT.md), [MIGRATION_STRATEGY.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/MIGRATION_STRATEGY.md), [FEATURE_PARITY_CHECKLIST.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/FEATURE_PARITY_CHECKLIST.md), [TECHNICAL_RISKS.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/TECHNICAL_RISKS.md)

---

## 1. Migration Principles & Non-Negotiable Constraints

1. **Preserve the Original Web Implementation:** Keep `index.html`, `js/`, `css/`, `tools/`, and `data/` intact during migration (`AGENTS.md` Project Protection #6). Godot files will live cleanly alongside them (`project.godot`, `scenes/`, `scripts/`, `assets/`, `tests/`) and read the existing `data/*.json` files directly.
2. **Life-Sim Foundation First:** Preserve every original life-simulation loop, balance formula (`data/balance.json`), and content dataset before layering 2D exploration (Phase 4) and real-time combat (Phase 5).
3. **Strict Decoupling & Command Flow:** Replace the JS global-namespace coupling (`js/engine.js` mutating everything, `js/items.js:mod` calling 7 sibling modules, `js/ui.js` directly mutating `S.meta.lives` and `G.karma.buy`) with:
   `Player Input → Gameplay Command → System Validation → State Update → EventBus Signal → UI Refresh → Save`.
4. **Ignore Orphaned Legacy Files:** Do **not** port `js/techniques.js` or `data/techniques.json` (superseded by `js/paths.js` and `data/paths.json` in v0.21/v0.22); preserve only the `p.tech → p.paths` save migration rule when importing legacy v1 web saves.
5. **Offline-First & Zero External Runtimes:** Pure GDScript only (`.agents/rules/godot-architecture.md` #1); no JS runtime embedding, no network calls, no paid APIs.

---

## 2. Target Godot 4 Architecture

Follows `CULTIVATION_LIFE_ANTIGRAVITY_PACK.md` Part 4:

```text
CultivationLife/
├── project.godot
├── scenes/
│   ├── boot/                # Bootloader, ContentRegistry init, Save preload
│   ├── main_menu/           # New Life, Continue, Import Web Save, Settings, Help
│   ├── character_creation/  # 20-pt creator + random birth flow
│   ├── life_simulation/     # Main HUD, life log, stat bars, actions, System/Bag/Manuals/People/Karma tabs
│   ├── world_map/           # Phase 4 region overview & travel
│   ├── exploration/         # Phase 4 2D top-down/isometric village, forest, mountain, town, sect
│   ├── combat/              # Phase 5 real-time arena + auto-resolve report view
│   ├── cultivation/         # Manual rank-up, skill selection, tribulations, hybrid merging
│   ├── sect/                # Sect hall, mission board, roster, contract negotiation
│   └── ui/                  # Shared components (confirmation modals, item cards, RichText log)
├── scripts/
│   ├── core/                # Autoloads & core services: GameManager, GameState, TimeManager,
│   │                        # EventBus, SaveManager, ContentRegistry, EventResolver, WorldSimulator, ModifierRegistry
│   ├── simulation/          # Pure RefCounted rule engines (zero Node/UI dependency):
│   │                        # ConditionEvaluator, ValueRange, CultivationRules, BreakthroughRules,
│   │                        # BattleCalculator, GeneticsRules, TournamentScout, BalanceSimulator
│   ├── systems/             # Domain managers wired to EventBus & GameState:
│   │                        # CultivationSystem, InventorySystem, FamilySystem, PeopleSystem, SectSystem,
│   │                        # TournamentSystem, StatusSystem, TalentSystem, ActivitySystem, QuestSystem,
│   │                        # RaidSystem, StrategySystem, KarmaSystem, AchievementSystem, CombatSystem
│   ├── entities/            # Phase 4/5 character, NPC, enemy, projectile/hitboxes
│   └── ui/                  # Scene controllers (read-only state binding + command dispatch)
├── data/                    # Existing validated JSON files reused directly (+ additive Godot extensions later)
├── assets/                  # Illustrated xianxia art, portraits, 2D tiles, VFX, audio, fonts (Phase 4–10)
├── tests/
│   ├── unit/                # Condition DSL, modifiers, formulas, riders, genetics, save validator
│   ├── integration/         # Full flows: create -> cultivate -> breakthrough -> save -> load
│   ├── simulation/          # Headless Monte Carlo balance runner (port of tools/simulate.js)
│   └── save_compatibility/  # Fixtures from web v0.20/v0.22 exports + Godot v2 saves
└── docs/                    # audit/ (done), architecture/, gameplay/, development/, ROADMAP.md, etc.
```

---

## 3. System Reuse, Porting & Replacement Breakdown

### 3.1 Reused Directly (Zero Rewrite)
All active content JSON datasets in `data/` (`~850 KB` raw, 100% valid JSON):
- `realms.json` (11), `roots.json` (6), `balance.json`, `flavor.json`
- `items.json` (67), `paths.json` (107 manuals), `skills.json` (2,493 skills), `skillfx.json` (29 riders)
- `sects.json` (7 sects / 49 ranks), `missions.json` (31), `enemies.json` (33), `dungeons.json` (11)
- `people.json` (10 relations, 10 traits, 6 pets), `activities.json` (70), `talents.json` (16), `status.json` (12)
- `strategies.json` (20), `quests.json` (27), `karma.json` (16 nodes), `achievements.json` (68), `chronicle.json` (152)
- `data/events/*.json` (34 files, **412 events**)

### 3.2 Ported to Pure GDScript (`scripts/simulation/` & `scripts/systems/`)
| JS Module(s) | Target GDScript Module(s) | Key Porting Requirements |
|---|---|---|
| `util.js` | `GameRng` | Wrap `RandomNumberGenerator` so tests and Monte Carlo sims can fix deterministic seeds. |
| `conditions.js` | `ConditionEvaluator` | Port regex `!name:arg op num`, all 42+ `NUM_NAMES`, and 11 special prefixes (`flag:`, `since:`, `root:`, `sect:`, `cause:`, `partner:`, `item:`, `talent:`, `path:`, `ethos:`, `npc:`). |
| `items.js` (`mod`) | `ModifierRegistry` + `InventorySystem` | Replace hard-coded 7-module calls in `G.items.mod` with registered provider callables (`sects`, `family`, `people`, `talents`, `paths`, `status`, `karma`, `equipment`, `sets`) and preserve `CAPS` (`guard: 0.6`, `vitality: 0.8`, `safety: 0.1`). |
| `engine.js` (`applyEffects`, `choose`, `ageUp`, `seclude`) | `TimeManager`, `EventResolver`, `CommandDispatcher` | Split 704-line `engine.js`. `ValueRange` helper handles `number`, `[min,max]`, `{base,perRealm}`, and `"-all"`. `EventResolver` dispatches 30+ effect keys via handler map + `EventBus` signals. |
| `paths.js` | `CultivationSystem` | Port 3-manual cap, 9 ranks, `methodYearsMult: 1.5`, elemental affinity (`1.3x`/`0.7x`), rank 3/5/7/9 tribulations, `ethos`, secret `evolve.needs`, `merge()` hybrids, `chosenBy`, and `makeCommon`. |
| `engine.js` (breakthrough/meditate/toxin) | `BreakthroughSystem`, `ToxinRules` | Port `passiveQi`, `breakChance`, `bestPill`, `pillBonus`, heart demons, and pill toxin (`-8/yr`, penalties at 45/70/100+). |
| `family.js`, `people.js` | `FamilySystem`, `PeopleSystem` | Port partner genetics, 3-child blending, heir legacy, NPC lifecycle, `{name}/{he}/{rich}` token substitution, sect roster, backers. |
| `sects.js`, `tournament.js` | `SectSystem`, `TournamentSystem` | Port auditions, 7 ranks, mission board, escalating 7-year duty penalty, estate holdings, age-18 bracket, `FAVOR` scouting, contracts, and renegotiation. |
| `talents.js`, `status.js`, `activities.js`, `quests.js`, `karma.js`, `achievements.js`, `chronicle.js`, `raids.js`, `strategies.js` | Corresponding `scripts/systems/*.gd` + `WorldSimulator` | Direct modular ports subscribing to `TimeManager` yearly ticks and `EventBus` events. |
| `battle.js` | `AutoBattleEngine` + `SkillBuilder` | Port `skillOf`, all 29 riders (`R`), `autoChoice`, `foeChoice`, and collapsible combat report logic. |
| `tools/build.js`, `tools/simulate.js` | `ContentRegistry.validate_all()` + `tests/simulation/balance_sim.gd` | Validate JSON schemas, condition strings, item/path/skill/flag/`next` references on boot/test; run headless Monte Carlo parity checks. |

### 3.3 Replaced with Native Godot 4 Implementations
- **UI (`js/ui.js`, `css/style.css`, `index.html`, `js/help.js`):** Control-node scenes + custom xianxia `Theme` (jade, parchment, dark wood, restrained gold). Replace `confirm()` dialogs with Godot `ConfirmationDialog`/custom modal, hover `title` tooltips with tap-to-inspect cards, and `<a class="npcname">` log links with `RichTextLabel` `[url=npc_id]` + `meta_clicked` signals.
- **Audio (`js/audio.js`):** `AudioManager` using `AudioStreamPlayer` buses (`Master`, `SFX`, `Music`) supporting karma-reactive ambient tracks and SFX.
- **Persistence & Settings (`js/state.js`, `js/settings.js`, `sw.js`):** `SaveManager` (`user://saves/`), `SettingsManager` (`ConfigFile` `user://settings.cfg`), `FileDialog` / Android JSON export-import.
- **Exploration & Combat Presentation (Phases 4–5):** New 2D top-down/isometric scenes and real-time combat arena.

### 3.4 Data Parsing Safeguards in Godot 4 (`ContentRegistry`)
- **Float-to-Int Normalization:** `JSON.parse_string()` yields `float` for JSON integers. `ContentRegistry` must normalize integer fields (`realm`, `minRealm`, `maxRealm`, `tier`, `grade`, `price`, `minAge`, `maxAge`, `sev`, `floors`) during load so array indexing and `==` comparisons never fail.
- **Discard `data/bundle.js` at Runtime:** Godot loads `data/*.json` and `data/events/*.json` directly via `DirAccess` / `FileAccess`.

---

## 4. Save Compatibility & Migration Plan

1. **Versioned Godot Save Schema (`save_version: 2`):**
   ```json
   {
     "game": "cultivation-life",
     "save_version": 2,
     "engine": "godot4",
     "app_version": "0.22.0-godot",
     "saved_at_unix": 1797000000,
     "meta": { "karma": 0, "lives": 0, "spent": 0, "upgrades": {}, "achievements": {} },
     "player": { "...": "normalized p schema" }
   }
   ```
2. **Atomic Writes & Rolling Backups:** Write to `user://saves/slot_0.tmp`, validate JSON round-trip, rotate existing save to `slot_0.bak`, then rename `slot_0.tmp` → `slot_0.json`. Never overwrite valid saves with corrupt/empty buffers.
3. **Web Save (`version: 1`) Import Support:**
   - `SaveMigrator.migrate(raw_dict)` detects web exports (`game == "cultivation-life"` and `version == 1` or `{ p, meta }` without `save_version`).
   - Re-implements `js/state.js:normalize()` and `migrateArts()` + `G.paths.migrate()`: converts legacy `p.pills`, `p.tech` → `p.paths` (`rankV = 22`), fills missing `people`/`children`/`talents`/`estate`/`refine`/`strats`, strips unknown item/path/quest IDs cleanly, and clears dangling `"__battle__"` / `"__raid__"` / `"__offers__"` pending states if payload is missing.
4. **Log Bounded Storage:** Cap persisted `player.log` (e.g., latest 500 entries, or archive older entries into a separate `chronicle_archive` array) to prevent Android JSON bloat on multi-hundred-year immortal runs.

---

## 5. Phase 5 Combat Architecture Proposal: Real-Time vs. Auto-Resolve

### The Core Design Tension
- **Original game (`js/battle.js`):** Turn-based **auto-resolved** combat powered by **2,493 generated skills**, **29 tactical riders** (`flurry`, `riposte`, `silence`, `haste`, `charge`, `free`, `lifebloom`, `armorbreak`, etc.), and **20 conditional strategies** (`turnMax`, `hpBelow`, `foeStronger`). Battles resolve instantly from event choices, dungeon floors, and social duels, keeping life-sim pacing brisk (30–80+ years per life).
- **Target vision (`CULTIVATION_LIFE_ANTIGRAVITY_PACK.md` Part 1 & Part 5 Phase 5):** Real-time 2D RPG combat with player movement, basic attacks, 3+ cultivation abilities, dodge, cooldowns, enemy AI, status effects, and manual responsiveness—while preserving the life simulator as the foundation (`AGENTS.md` Gameplay #1–#2).

### Comparison of Approaches

| Option | Description | Pros | Cons | Verdict |
|---|---|---|---|---|
| **1. Full Replacement** | Delete turn-based auto-battle completely; force every fight (`wolf`, `bandit`, `spar`, dungeon trash, tournament bouts) into a real-time arena. | Single combat codebase; maximal RPG feel. | Severe pacing drag/grind (`AGENTS.md` Gameplay #6 warns: *"Avoid unnecessary grind"*); high risk of breaking 412 existing event/mission/raid balance and wasting the 20 turn-based strategies. | **Reject** |
| **2. Parallel Separate Systems** | Keep turn-based auto-battle for old events and build an unrelated real-time system for exploration. | Zero risk to old events. | Fractured player experience: skills, weapons, and strategies behave inconsistently between "event fights" and "world fights"; violates "every major system should interact". | **Reject** |
| **3. Unified Hybrid Combat Architecture (Recommended)** | **One unified `CombatSkill` / `CombatantStats` derivation layer** feeds **two execution modes**: **(a) Real-Time Arena (Primary RPG Mode)** for exploration encounters, boss fights, important duels, and player-chosen fights; and **(b) Fast Auto-Resolve Mode** (preserving `js/battle.js` logic) available as a toggleable option, for minor/routine event ambushes, or when a player prefers classic life-sim pacing. | Preserves 100% of manuals, 2,493 skills, 29 riders, and 20 strategies; delivers real-time RPG combat for Phase 5; prevents tedious grind on 400+ events; keeps automated balance simulation (`tools/simulate.js`) possible in headless tests. | Requires designing a clean shared rider-mapping table between turn-based and real-time behaviors. | **RECOMMENDED** |

### How the Hybrid Proposal Works in Practice
1. **Single Source of Truth (`CombatLoadoutBuilder`):** Both modes read the exact same player character (`realm`, `health`, `equipment`, `refine`, `sets`, `talents`, `paths`, chosen `skills`, `skillOff`, and `strategies`).
2. **Unified 29-Rider Mapping (`skillfx.json`):**
   - **Real-Time Mapping:** Turn-based riders translate cleanly to real-time seconds/charges (e.g., `turns: 3` → `duration: 4.5s` or `3` hits; `flurry` → multi-hit combo/burst projectiles; `riposte`/`reflect` → timed parry/thorns window; `haste` → cooldown & attack speed boost; `silence` → ability lockout debuff; `charge` → next-ability damage multiplier; `dodge` → i-frame/evasion window; `bleed`/`burn`/`poison` → timed DoT ticks).
   - **Strategy Mapping (`strategies.json`):** `turnMax: 1` → opening `5s` / first strike; `turnMax: 3` → first `12s`; `hpBelow: 0.5` → HP < 50%; `foeStronger` → enemy realm > player realm.
3. **Player Choice & Pacing Rules:**
   - **Manual Real-Time Arena (Default for Phase 4/5 world encounters, dungeon bosses, major story duels):** Player moves, basic-attacks, dodges, and triggers up to 3–4 active skills (derived from equipped manual picks, or a player's active loadout) + healing pills on cooldowns, or clicks **Retreat** / **Auto-Fight** (AI pilot!).
   - **Instant Auto-Resolve (Toggleable in Settings or "Quick Resolve" prompt before minor event/mission fights):** Uses ported `AutoBattleEngine` (`js/battle.js`) so pure life-sim players or late-game cultivators aren't forced into 50 repetitive wolf fights, while still applying `woundShare`, `loot`, `strategies` XP, and battle reports.
   - **Consistent Outcomes:** Both modes emit the identical `combat_finished(result, remaining_hp_ratio, report)` signal to `EventResolver` / `RaidSystem`.

---

## 6. Feature Dependency Graph

```text
Phase 0: Core Shell (GameManager, EventBus, GameState, TimeManager, SaveManager, ContentRegistry)
   │
   ├──► Phase 1: Life-Sim Core (ConditionEvaluator, ModifierRegistry, CharGen, EventResolver,
   │                            Activities, Inventory Basic, Family/Heirs, Karma, Achievements)
   │       │
   │       ├──► Phase 2: Cultivation (CultivationSystem 9-rank/skills/evolutions/hybrids,
   │       │                          BreakthroughSystem, StatusEffects, Pill Toxin)
   │       │       │
   │       │       └──► Phase 3: Narrative & Social Parity (People/Social, Quests, WorldChronicle,
   │       │                                                Talents depth, Tournament/Contracts, AutoBattle Parity)
   │       │               │
   │       │               ├──► Phase 4: 2D World Map & Exploration (Starting Region, Travel Time,
   │       │               │                                        Gathering, Dungeon Scenes)
   │       │               │       │
   │       │               │       └──► Phase 5: Hybrid Real-Time Combat (Arena, 3 Enemies, Abilities,
   │       │               │                                          29 Riders, Strategies, Loot/Wounds)
   │       │               │               │
   │       │               │               └──► Phase 6: Inventory, Equipment & Crafting
   │       │               │                             (Refining, Sets, Alchemy, Forging Recipes)
   │       │               │
   │       │               └──► Phase 7: Sects & Factions (Sect Halls, Politics, Tournaments,
   │       │                                               Missions, Duty, Estate, Renegotiation)
   │       │                       │
   │       │                       └──► Phase 8: Living World & NPC Simulation (LOD Sims, NPC Goals,
   │       │                                                                Schedules, Faction Moves, History)
   │       │                               │
   │       │                               └──► Phase 9: Death, Reincarnation & Legacy (Generational Records,
   │       │                                                                            Past-Life Memories, Ancestral Halls)
   │       │                                       │
   │       │                                       └──► Phase 10: Content Expansion, Art/Audio Polish,
   │       │                                                      Android & PC Release QA
```

---

## 7. Technical Risks Summary & Mitigations

*(Full register in [TECHNICAL_RISKS.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/TECHNICAL_RISKS.md))*

1. **R-01 Environment Gap (No Godot 4 or Node installed locally):** Verify and install Godot 4.x (standard GDScript build + Android export templates) before Phase 0 starts.
2. **R-02 Condition DSL & Effect Parity Drift:** Build comprehensive unit tests in Phase 1 testing every operator, `npc:` / `since:` / `flag:` prefix, and validating all 412 events on load.
3. **R-03 Circular Coupling from `engine.js` / `items.js`:** Enforce `EventBus` + `ModifierRegistry` registration from Phase 0; forbid direct cross-system references.
4. **R-04 Combat Mode Mismatch:** Mitigated by the Hybrid Combat Architecture (shared `CombatLoadoutBuilder` + explicit 29-rider real-time translation table).
5. **R-05 JSON Float/Polymorphic Typing in GDScript:** Normalize integers and polymorphic `{base,perRealm}` / `[min,max]` / `"-all"` specs inside `ContentRegistry` schemas.
6. **R-06 Progression & Balance Drift:** Port `tools/simulate.js` into `tests/simulation/balance_sim.gd` in Phase 1–3 and verify the baseline (~12% Void Refinement / realm 6+, <10% early death under bot play).
7. **R-07 Save Corruption & Log Bloat:** Use atomic temp+backup writes, `save_version` migrations, v1 web save tests, and log capping.
8. **R-08 Touch UX Regressions:** Replace hover tooltips and `confirm()` dialogs with touch-first cards and non-blocking Godot modals; maintain >= 48dp hit targets.

---

## 8. Milestones & Acceptance Criteria (Phases 0–10)

### Phase 0 — Migration Foundation
- **Deliverables:** `project.godot`, directory scaffold, `GameManager`, `GameState`, `TimeManager`, `EventBus`, `SaveManager` (v2 + atomic backup + v1 importer stub), `ContentRegistry` (loading & validating `data/*.json`), `MainMenu` scene, GUT/headless test runner, initial `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md`, `docs/TESTING.md`.
- **Acceptance Criteria:**
  - Godot project opens cleanly and boots to `MainMenu` with zero errors/warnings.
  - `ContentRegistry` loads and validates all 21 root JSON files and 34 event files (412 events, 107 manuals, 2,493 skills, 67 items, 7 sects, etc.).
  - Save/load round-trip and corrupt-save fallback pass automated tests in `tests/unit/` and `tests/save_compatibility/`.
  - Original web files in repo remain unmodified and playable.

### Phase 1 — Character Creation & Life Simulation Core
- **Deliverables:** `ConditionEvaluator`, `ModifierRegistry`, `CharacterGenerator` (random + 20-pt creator), `EventResolver`, `LifeSimulationHUD`, `Bag/Market` (basic buy/sell/use/equip), `ActivitySystem`, `FamilySystem` (partner, children, heir continuation), `KarmaSystem`, `AchievementSystem`.
- **Acceptance Criteria:**
  - Player can create a random or customized character and advance year-by-year (`Age Up`).
  - All life-sim condition expressions and `ValueRange` effects resolve without runtime errors.
  - Death and retirement compute karma, unlock achievements, store `meta`, and allow starting a new soul or continuing as an heir.
  - Full Phase 1 save/load & legacy v1 web save import pass `tests/integration/` and `tests/save_compatibility/`.

### Phase 2 — Cultivation System Parity
- **Deliverables:** `CultivationSystem` (107 manuals, 3-manual cap, 9 ranks, skill selection UI, tribulations at 3/5/7/9, ethos, hidden evolutions, hybrid merging), `BreakthroughSystem` (11 realms, 6 roots, meditate, seclude 10 yrs, pills, heart demons), `StatusSystem` (12 afflictions + cures), pill toxin overdose.
- **Acceptance Criteria:**
  - Mortal without a manual generates 0 qi; acquiring a manual enables qi gain, meditation, and seclusion.
  - Breakthrough odds, caps, pill consumption, failure penalties, and heart demons match `balance.json` rules.
  - Manual evolution and hybrid fusion work and persist across save/load.

### Phase 3 — Events, Relationships, Quests, Tournament & Parity Gate
- **Deliverables:** `PeopleSystem` (birth family, friends, rivals, mentors, pets, social actions, clickable log NPC names), `TalentSystem` (16 talents), `QuestSystem` (27 quests + System window), `WorldChronicle`, `TournamentSystem` (age-18 bracket, 5-person cast, recruiter scouting & contracts), `AutoBattleEngine` + `StrategySystem` (for initial event/mission/raid combat parity), headless `balance_sim.gd`.
- **Acceptance Criteria:**
  - 100% parity checklist items for Phases 1–3 pass automated unit/integration tests.
  - Headless Monte Carlo simulation (`200+` seeded lives) completes with zero script errors and matches target realm/lifespan distributions (~12% realm 6+ under bot play).

### Phase 4 — World Map & Exploration (Vertical Slice Region)
- **Deliverables:** Starting region (1 village, 1 town, 1 forest, 1 mountain, 1 sect location), player 2D movement (keyboard/mouse + Android virtual joystick/tap-to-move), location transitions, NPC placement, resource gathering, exploration events, travel time integration with `TimeManager`, playable dungeon scenes evolving `RaidSystem`.
- **Acceptance Criteria:**
  - Player moves seamlessly between all 5 starting locations on desktop and touch controls.
  - Travel and gathering advance consistent simulation time without breaking yearly life events.
  - Entering dungeons/locations preserves state across save/load.

### Phase 5 — Hybrid Real-Time Combat & RPG Progression
- **Deliverables:** `CombatLoadoutBuilder`, 2D real-time combat arena (player, basic attacks, dodge, 3+ active skills mapped from `skills.json` + 29 `skillfx.json` riders, cooldowns, status effects, 3 initial enemy archetypes + AI, retreat), Strategy real-time adapter, and optional Auto-Resolve mode (`AutoBattleEngine`).
- **Acceptance Criteria:**
  - Real-time combat starts from exploration/events, applies equipment/refining/strategy/manual stats, and concludes cleanly (win/lose/retreat) updating persistent HP/wounds, loot, and logs.
  - Auto-Resolve option produces consistent outcomes for players preferring classic life-sim pacing.
  - Touch controls (movement + skill/dodge buttons) are responsive on mobile aspect ratios.

### Phase 6 — Inventory, Equipment & Crafting
- **Deliverables:** Full 6-slot equipment UI, +0–+5 refining, 3 gear sets, item comparison, `Equip Best`, plus new RPG Alchemy (pills/antidotes) and Forging (gear/materials) recipe systems.
- **Acceptance Criteria:**
  - Crafting recipes load from JSON (`data/recipes/`), validate materials, integrate pill toxin/quality, and preserve item state across save/load.

### Phase 7 — Sects & Factions
- **Deliverables:** Playable sect hub integration, auditions, 7 ranks, promotion trials, mission board, compulsory duty escalation, sect roster interactions/backers, contract renegotiation, personal estates/disciples, faction reputation & rivalries.
- **Acceptance Criteria:**
  - Joining, progressing ranks, neglecting duties, renegotiating contracts, and faction reactions work across both sect UI and world locations.

### Phase 8 — Living World & NPC Simulation
- **Deliverables:** `WorldSimulator` tiered LOD simulation (active location vs. nearby vs. distant region—no per-frame simulation of distant NPCs), NPC goals/schedules/cultivation, NPC-to-NPC relationship shifts, faction events, persistent world history log.
- **Acceptance Criteria:**
  - Important NPCs pursue goals and progress realms independently; distant simulation maintains 60 FPS target on Android profiles without per-frame stalls.

### Phase 9 — Death, Reincarnation & Legacy
- **Deliverables:** Expanded generational legacy system: life chronicles, ancestral records, disciples/descendants persistence, reincarnation memories/events influencing future lives, full Karma tree + respec + heirloom inheritance polish.
- **Acceptance Criteria:**
  - Multi-generation bloodlines and reincarnated souls carry persistent world history, heirs, karma, and past-life triggers across saves.

### Phase 10 — Content Expansion, Visual/Audio Polish & Release Prep
- **Deliverables:** Illustrated xianxia art/portraits/VFX/lighting pass, `AudioManager` SFX & karma-reactive music, interactive tutorial replacement, Android & PC export pipelines, full save compatibility & soak testing, `docs/FEATURE_STATUS.md` verification.
- **Acceptance Criteria:**
  - Complete vertical slice and full starting region playable offline on both Windows/PC and Android with zero critical bugs or save corruption.

---

## 9. Open Decisions Before Phase 0 Approval

1. **Godot Version Pin:** Recommend **Godot 4.3+ (or latest stable 4.x GDScript)** — confirm your target installed version.
2. **Phase 5 Combat Confirmation:** Confirm approval of the **Hybrid Combat Architecture** (Real-time 2D arena as primary RPG mode + shared skill/rider pipeline + optional Auto-Resolve for life-sim pacing).
3. **Legacy JS Cleanup Timing:** Recommend keeping original web files untouched through Phase 3 as a reference oracle, archiving/removing them only after Phase 3 parity passes.
