# Cultivation Life — Complete Godot 4 Migration Plan

**Status:** PROPOSED — Awaiting Approval (No implementation started; original web repository untouched)  
**Target Engine & Language:** Godot `4.8.stable.official.6b1d9928d` / GDScript (2D + selective 2.5D, Control-node UI, Offline-first, Android + PC)  
**Verified Local Reference Tooling:** `node v26.15.0` (`node tools/simulate.js` verified running from repo root; see [TESTING.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/TESTING.md))  
**Baseline Audited:** `ThatOneJobber/cultivation-life` v0.22.0 (`993f944` + setup `32f2c24`)  
**Audit Evidence:** [REPOSITORY_AUDIT.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/REPOSITORY_AUDIT.md), [EXISTING_FEATURES.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/EXISTING_FEATURES.md), [GAMEPLAY_SYSTEMS_MAP.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/GAMEPLAY_SYSTEMS_MAP.md), [TECHNICAL_ASSESSMENT.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/TECHNICAL_ASSESSMENT.md), [MIGRATION_STRATEGY.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/MIGRATION_STRATEGY.md), [FEATURE_PARITY_CHECKLIST.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/FEATURE_PARITY_CHECKLIST.md), [TECHNICAL_RISKS.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/audit/TECHNICAL_RISKS.md)

---

## 1. Migration Principles & Non-Negotiable Constraints

1. **Preserve the Original Web Implementation:** Keep `index.html`, `js/`, `css/`, `tools/`, and `data/` intact during migration (`AGENTS.md` Project Protection #6). Godot files will live cleanly alongside them (`project.godot`, `scenes/`, `scripts/`, `assets/`, `tests/`) and read the existing `data/*.json` files directly.
2. **Life-Sim Foundation First:** Preserve every original life-simulation loop, balance formula (`data/balance.json`), and content dataset before layering 2D exploration (Phase 4) and real-time combat (Phase 5).
3. **Strict Decoupling & Command Flow:** Replace the JS global-namespace coupling (`js/engine.js` mutating everything, `js/items.js:mod` calling 7 sibling modules, `js/ui.js` directly mutating `S.meta.lives` and `G.karma.buy`) with:
   `Player Input → Gameplay Command → System Validation → State Update → EventBus Signal → UI Refresh → Save`.
4. **Exclude Orphaned Legacy Files:** Do **not** port `js/techniques.js`, `data/techniques.json`, or `data/events/techniques.json` (superseded by `js/paths.js`, `data/paths.json`, and `data/events/methods.json` in v0.21/v0.22; `data/events/techniques.json` duplicates 5 IDs and breaks `tools/build.js` with 17 errors). `ContentRegistry` must load the **407 active events** (33 active event files, excluding `data/events/techniques.json`), and preserve only the `p.tech → p.paths` save migration rule when importing legacy v1 web saves.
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
- `data/events/*.json` (33 active files, **407 active events**; excluding orphaned `data/events/techniques.json`)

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

### How the Hybrid Proposal Works in Practice (Concrete Equivalence Specification)

To keep **Auto-Resolve** (`AutoBattleEngine`) and **Real-Time Arena** (`RealTimeCombatController`) behaviorally equivalent and driven by a single source of truth, both executors share four core modules and one data-driven rules file:

#### 5.1 Single Source of Truth (`data/combat_rules.json` + Shared Simulation Layer)
1. **`data/combat_rules.json` & `CombatRuleTable` (`scripts/simulation/combat_rule_table.gd`):**
   Loaded once by `ContentRegistry`. Defines the canonical time/beat quantum and every rider/strategy translation rule so neither executor hard-codes magic numbers:
   - `turn_seconds: 2.0` — **1 canonical combat beat = 1 turn** in Auto-Resolve and **`2.0s` of combat clock** in Real-Time (`turnLimit: 40` in `balance.json` → `80.0s` real-time draw limit).
   - **Beat Clock (`CombatClock`):** Real-time tracks `elapsed_sec: float` and exposes `beat: int = 1 + int(floor(elapsed_sec / turn_seconds))` (beat 1 = `[0.0s, 2.0s)`, beat 2 = `[2.0s, 4.0s)`, etc.). Auto-resolve sets `beat = turn` directly (`1, 2, 3...`).
   - **Shared Periodic Tick (`on_beat_advanced`):** Energy regen (`energyRegen: 3`), strategy periodic effects (`regen`, `heal`, `foeEn`), and DoT ticks (`bleed`, `burn`, `poison` with `x1.4` escalation) fire **once per beat** (every `2.0s` in real-time, once per round in auto-resolve).
2. **`CombatLoadoutBuilder` (`scripts/simulation/combat_loadout_builder.gd`):**
   Converts `GameState` + enemy definition into identical `CombatantState` & `CombatSkillDef` records (`skillOf` + `magOf` + `29` riders + `strategies` + `meInfo`/`foeInfo` caps).
3. **`CombatMath` (`scripts/simulation/combat_math.gd`):**
   Pure functions shared by both executors for `calc_hit_damage()`, `apply_shield_and_hp()`, `apply_after_hit()`, `calc_flee_chance()`, and `calc_post_battle_health()` (`woundShare: 0.6`).

#### 5.2 Canonical Rider Equivalence Table (`skillfx.json` → `combat_rules.json`)
Every rider in `data/skillfx.json` (plus strategy turn triggers) reads its parameters from `combat_rules.json`:

| Rider / Trigger | Turn-Based Auto-Resolve Behavior | Canonical Real-Time Mapping (from `combat_rules.json`) | Shared State Field |
|---|---|---|---|
| `turnMax: N` (strategies) | Active while `turn <= N` (`turnMax: 1` = round 1) | Active while `clock.beat <= N` (e.g., `turnMax: 1` = `[0.0s, 2.0s)`) | `clock.beat <= N` |
| `turnMin: N` (strategies) | Active while `turn >= N` (`turnMin: 4` = round 4+) | Active while `clock.beat >= N` (e.g., `turnMin: 4` = `elapsed >= 6.0s`) | `clock.beat >= N` |
| `opener` | Bonus if `turn == 1 \|\| foe.hp >= foe.max` | Bonus if `clock.beat == 1 \|\| foe.hp >= foe.max` (same predicate) | `CombatMath.is_opener()` |
| `flurry` | `hits` (2 or 3) blows at `hitMult` (`0.62`/`0.46`) | Multi-hit burst of `hits` hitbox/projectile pulses (`0.12s` stagger) at identical `hitMult` | `sk.hits`, `sk.hit_mult` |
| `riposte` | `turns: 3`; counter-strikes each incoming hit for `basicOf * pct` | `duration_beats: 3` (`6.0s`); melee/ranged counter-pulse triggered on taking hit (internal ICD `0.35s`) | `fx.riposte` (`pct`, `beats_left`) |
| `reflect` | `turns: 3`; returns `pct` of incoming damage | `duration_beats: 3` (`6.0s`); returns identical `pct` of incoming hit damage | `fx.reflect` (`pct`, `beats_left`) |
| `silence` | `turns: 2..3`; locks skills (`action -> strike`) | `duration_beats: 2..3` (`4.0s`/`6.0s`); disables active skills, basic attack still allowed | `fx.silence` (`beats_left`) |
| `haste` | `turns: 3`; `chance` per turn for extra basic `strike` | `duration_beats: 3` (`6.0s`); reduces attack/ability cooldowns by `chance * 0.45` **and** rolls bonus strike proc per beat | `fx.haste` (`chance`, `beats_left`) |
| `charge` | Next `attack` skill deals `mult` damage, then clears | Next cast `attack` skill deals identical `mult`, then clears (`delete fx.charge`) | `fx.charge` (`mult`) |
| `free` | Next skill costs `0` energy, then clears | Next cast skill with `cost > 0` costs `0` energy, then clears | `fx.free` (`bool`) |
| `stun` | `1` turn lost | `stun_beats: 1` (`2.0s` action/movement lock); blocked by `stoneskin` | `fx.stun` (`beats_left`) |
| `bleed` / `burn` / `poison` | `3` / `2` / `4` turns DoT (`poison` `x1.4`/turn) | `3` / `2` / `4` beat ticks (every `2.0s`, identical `dmg` & `x1.4` poison scaling) | `fx.dots[]` (`beats_left`) |
| `guard` / `dodge` / `buff` / `hex` / `mark` / `sunder` / `absorb` / `stoneskin` / `regen` / `fortune` | `2..3` turns timed modifiers | `2..3` beats (`4.0s..6.0s`) evaluated via identical `CombatMath` multipliers | `fx.<key>.beats_left` |
| `lifesteal`, `pierce`, `keen`, `drain`, `execute`, `recoil`, `desperate`, `cleanse`, `lifebloom`, `rally` | Instant / hit-time formulas | Identical `CombatMath` hit/cast formulas (zero divergence) | `CombatMath` |

*Note on skill cooldowns in Real-Time:* Active skills get `cooldown_sec = max(1.0, (cost / 4.0) * turn_seconds)` (plus global GCD `0.6s`) so energy economy (`energyBase + energyPerRealm`, `energyRegen: 3/beat`, `strikeEnergy: 4`) paces identically to turn-based skill cadence.

#### 5.3 Guaranteed Equivalent Strategy Evaluation (`StrategyEvaluator`)
- **Single Evaluator:** `StrategyEvaluator.evaluate_mods(equipped_strategies, snapshot: CombatSnapshot) -> StrategyMods` is the **only** code in the project that reads `strategies.json` `when` blocks (`turnMax`, `turnMin`, `hpBelow`, `foeStronger`, `foeHpBelow`) and computes `levelBonus` scaling (`1 + 0.2 * (level - 1)`).
- **Unified `CombatSnapshot`:** `{ beat: int, me_hp: int, me_max: int, foe_hp: int, foe_max: int, me_realm: int, foe_realm: int }`.
- **Real-Time Evaluation Cadence (Hybrid Event-Driven + Beat-Aligned, Zero Per-Frame Polling):**
  1. Re-evaluates **immediately** on discrete state transitions: `on_combat_start`, `on_hp_changed` (when either combatant takes damage or heals), and `on_beat_advanced` (whenever `clock.beat` increments every `2.0s`).
  2. Updates `session.cached_strategy_mods` and emits `EventBus.combat_strategies_changed` only on change.
  - Because `beat` advances at deterministic `2.0s` boundaries and `hp/max` ratios come from integer `hp`/`max`, for any given `(beat, me_hp, foe_hp)` state, **Real-Time and Auto-Resolve receive the exact same `StrategyMods` down to the bit.**

#### 5.4 Divergence Prevention & Parity Testing (`tests/integration/combat_parity.gd`)
Introduced in **Phase 5** (alongside Phase 3's `tests/unit/test_auto_battle.gd` baseline tests):
1. **Deterministic Dual-Executor Parity Suite (`tests/integration/combat_parity.gd`):**
   - Constructs a matrix of test characters via `CombatLoadoutBuilder` covering **all 29 riders**, **all 20 strategies**, and realms `0..10`.
   - **Mode A (Lockstep Action Parity):** Runs `AutoBattleEngine` with a fixed `GameRng` seed and records the exact action sequence (`strike`, `defend`, `skill:<id>`, `item:<id>`). Feeds that identical action trace (spaced `1` action per `2.0s` beat, with spatial dodge disabled/canonicalized to `dodge` chance) into `RealTimeCombatController` stepped headlessly at fixed `delta = 1.0 / 60.0` with the same `GameRng` seed.
   - **Assertions:** Asserts **exact equivalence** of:
     - Final `combat_finished` signal (`result`: win/lose/flee, `end_beat`, `me_hp`, `foe_hp`, `wound_health` after `woundShare: 0.6`).
     - Resource consumption (`energy_spent`, `items_consumed`, `strategy_uses` increments).
     - Mid-fight `StrategyEvaluator` snapshots at every beat boundary.
2. **Statistical Spatial Parity Gate (Real-Time Dodge/Movement Enabled):**
   - Runs 100 seeded AI-vs-AI arena battles per archetype (`wolf`, `bandit_chief`, realm 3/6 bosses) in headless `RealTimeCombatController` vs. `AutoBattleEngine` and verifies win-rate and remaining-HP averages stay within calibrated tolerance bounds (`±12%`) so real-time combat never invalidates `balance.json` progression curves.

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

1. **R-01 Environment Status (Resolved for Core):** `godot 4.8.stable.official.6b1d9928d` and `node v26.15.0` are both installed and verified on `PATH` (see [TESTING.md](file:///c:/Users/ADMIN/Downloads/cultivation-life/docs/TESTING.md)). Only Android export template verification remains before Phase 10 mobile QA.
2. **R-02 Condition DSL & Effect Parity Drift:** Build comprehensive unit tests in Phase 1 testing every operator, `npc:` / `since:` / `flag:` prefix, and validating all 407 active events on load.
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
  - `ContentRegistry` loads and validates all 21 root JSON files and 33 active event files (407 active events, excluding orphaned `data/events/techniques.json`), 107 manuals, 2,493 skills, 67 items, 7 sects, etc.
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
- **Deliverables:** `data/combat_rules.json`, `CombatRuleTable`, `CombatLoadoutBuilder`, `CombatMath`, `StrategyEvaluator`, 2D real-time combat arena (`RealTimeCombatController` with movement, basic attacks, dodge, active skills, cooldowns, 3 enemy archetypes + AI, retreat), `AutoBattleEngine` quick-resolve integration, and `tests/integration/combat_parity.gd`.
- **Acceptance Criteria:**
  - Real-time combat starts from exploration/events, applies equipment/refining/strategy/manual stats, and concludes cleanly (win/lose/retreat) updating persistent HP/wounds, loot, and logs.
  - `tests/integration/combat_parity.gd` passes: identical `CombatLoadoutBuilder` inputs + fixed RNG seed + lockstep action traces produce matching outcomes, wound severity, strategy evaluations, and resource consumption across both `AutoBattleEngine` and headless `RealTimeCombatController`.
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

1. **Godot Version Confirmed:** Target runtime pinned to verified local **`4.8.stable.official.6b1d9928d`** (with `node v26.15.0` available for `tools/simulate.js` baseline comparisons).
2. **Phase 5 Combat Confirmation:** Confirm approval of the **Unified Hybrid Combat Architecture & Equivalence Specification** (Section 5.1–5.4: `data/combat_rules.json`, `2.0s` beat clock, shared `StrategyEvaluator` + `CombatMath`, and Phase 5 `tests/integration/combat_parity.gd`).
3. **Legacy JS Cleanup Timing:** Keep original web files untouched through Phase 3 as a reference oracle; exclude orphaned `js/techniques.js`, `data/techniques.json`, and `data/events/techniques.json` from Godot `ContentRegistry` loading.
