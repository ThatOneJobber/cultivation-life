# Gameplay Systems Map — Cultivation Life

**Audit Date:** 2026-12-12  
**Purpose:** Technical mapping of every gameplay system found in `ThatOneJobber/cultivation-life`, its exact implementation locations, mechanics, dependencies, and migration disposition.

---

## 1. Systems Present vs. Not Present (Verified)

### Implemented in Existing Repository
1. Character Generation & Origins
2. Character Attributes & Condition Evaluator
3. Cultivation Manuals, Progression, Evolution & Hybrids
4. Realms, Qi Gathering & Breakthroughs
5. Events, Choices & Outcome Resolution
6. Relationships & People Simulation (including Sect Roster)
7. Family, Genetics, Aging, Death & Heir Legacy
8. Sects, Factions, Missions & Contracts
9. Age-18 Tournament & Cast
10. Inventory, Equipment, Refining, Sets & Pill Toxin
11. Turn-Based Auto-Combat & Strategies
12. Dungeon Raids & Other-World Gates
13. Spare-Time Activities (`Do` Menu)
14. Inborn Talents & Status Effects
15. System Quests & Achievements
16. Karma Meta-Progression & Reincarnation
17. World Chronicle Simulation & Save System

### **NOT** Implemented in Existing Repository (Verified Absent)
- **2D/2.5D Spatial World Map or Movement:** No tilemaps, coordinates, or direct exploration; travel/dungeons are text/menu choices (`js/raids.js`, `data/activities.json`).
- **Real-Time Combat:** Combat (`js/battle.js`) is turn-based and currently auto-resolved immediately (`G.battle.auto(p)`).
- **Crafting / Alchemy / Forging Recipes:** Equipment upgrading is limited to single-item gold refining (`E.refineItem`, `js/engine.js:614-624`); there is no recipe/material crafting system.
- **NPC-to-NPC Independent Relationships / Schedules:** NPCs age, gain realms/ranks, and drift in bond toward the player (`js/people.js:214-285`), but do not track relationships or schedules with other NPCs.

---

## 2. Detailed System-by-System Map

### 2.1 Character Generation & Origins
- **What it does:** Initializes a new life (`p`), either randomized, customized via point-buy creator, or continued as an heir.
- **Where implemented:** `G.state.newLife`, `rollBackground` (`js/state.js:18-78`); `openCreator` (`js/ui.js:816-871`); `data/paths.json` (`config.birth.backgrounds`); `data/flavor.json`.
- **How it works:** Rolls spiritual root (5% base Heavenly + karma scaling + `karma.heavenlyBonus`), 0–2 talents, base stats (Health 80–95, Int/Luck 30–70 + karma bonus, Karma 50), background (`commoner`/`merchant`/`cultivator`), optional starting manual, and birth family (`G.people.birthFamily`).
- **Dependencies:** Depends on `G.talents`, `G.karma`, `G.paths`, `G.people`, `G.family`, `G.items`. Depended on by `ui.js` and `engine.js`.
- **Disposition:** **Port & Preserve** (move point-buy config `CR` from `js/ui.js:816` into data JSON; cleanly separate creator command from `S.meta.lives--` UI hack).

### 2.2 Character Attributes & Condition DSL
- **What it does:** Evaluates string predicates (`"if": [...]`) and computes effective numeric stats (base + equipment + set + sect + family + pet + talent + path + status + karma modifiers).
- **Where implemented:** `G.cond` (`js/conditions.js:1-156` — `parse`, `compare`, `value`, `test`, `testAll`, `validate`); `G.items.mod` (`js/items.js:75-84`).
- **How it works:** Regex `RE` parses `!name:arg op num` expressions across 42+ numeric keys (`NUM_NAMES`) and special tests (`flag:`, `since:`, `root:`, `sect:`, `cause:`, `partner:`, `item:`, `talent:`, `path:`, `ethos:`, `npc:`). `C.value` clamps `STAT_NAMES` (`health`, `intelligence`, `luck`, `karma`) to `[0, 100]` while `G.items.mod` caps `guard` (0.6), `vitality` (0.8), `safety` (0.1).
- **Dependencies:** Reads `G.state`, `G.items`, `G.sects`, `G.family`, `G.paths`, `G.people`, `G.talents`, `G.data`. Almost every system (`engine`, `quests`, `achievements`, `activities`, `people`, `paths`, `tools/build.js`) depends on `G.cond`.
- **Disposition:** **Port faithfully** to GDScript (`ConditionEvaluator` + `ModifierAggregator`) so all 412 events, 27 quests, 68 achievements, 70 activities, and 31 missions evaluate identically.

### 2.3 Realms, Qi Gathering & Breakthroughs
- **What it does:** Manages passive/active Qi gain across 11 realms and breakthrough attempts/penalties.
- **Where implemented:** `passiveQi`, `bestPill`, `breakCap`, `pillBonus`, `breakChance`, `failDamageRange`, `isBreakthroughReady`, `meditate`, `seclude`, `breakthrough` (`js/engine.js:18-61, 347-383, 527-559`); `data/realms.json`; `data/roots.json`; `data/balance.json`.
- **How it works:** `passiveQi` requires `age >= 6` and `PA.hasMethod(p)`. Breakthroughs consume the best `onBreakthrough` pill, roll against clamped `breakChance`, and on failure deduct HP (mitigated by `guard`), 30%–70% Qi, lifespan (realm >= 2), and Intelligence (heart demon from realm >= 4).
- **Dependencies:** Depends on `G.paths.hasMethod`, `G.items`, `G.cond`, `G.status`. Depended on by `seclude`, `quests`, `sects` (`minRealm`), `battle` (`scaleOf`), `strategies` (`slots`), `raids`.
- **Disposition:** **Port & Preserve** (exact formulas in `balance.json` should be preserved; expose as `CultivationSystem` / `BreakthroughSystem`).

### 2.4 Cultivation Manuals, Skills, Evolution & Hybrids
- **What it does:** Unified cultivation progression system governing 107 manuals, 9 ranks, skill selection, tribulations, ethos shifts, hidden evolutions, and manual fusion.
- **Where implemented:** `G.paths` (`js/paths.js:1-305`); `data/paths.json`; `data/skills.json`; `tools/gen-skills.js`.
- **How it works:** Tracks `p.paths[]` (`{ id, origin, years, tier, picks, pending }`) and `p.pathsEver` (cap 3, excluding `common` sect manuals). `yearly()` advances practice years (`+1` base, `+1` if secluded, `+1` if meditated), checks `targetTier`, triggers `tribulation()` at `trialRanks` `[3, 5, 7, 9]` for great manuals, and queues skill picks. `afterTier()` checks secret `evolve.needs`. `merge()` combines two rank-5+ manuals into a `hybrid`.
- **Dependencies:** Uses `G.talents`, `G.cond`, `G.items`, `G.status`, `G.battle.skillTip`. Used by `engine.js`, `battle.js`, `sects.js` (`makeCommon`), `people.js` (`npcMethods`), `family.js` (`legacy`).
- **Disposition:** **Port & Preserve** (core differentiator of v0.22; keep data schema and rank/evolution/hybrid rules intact).

### 2.5 Events, Choices & Outcome Resolution
- **What it does:** Filters eligible events, weights random selection, binds NPC targets (`with`), checks choice conditions, resolves ordered outcomes, and applies 30+ effect keys.
- **Where implemented:** `eligibleEvents`, `pickEvent`, `startEvent`, `nextQueued`, `outcomeChance`, `resolveOutcome`, `applyEffects`, `choose` (`js/engine.js:63-253, 385-401`); `data/events/*.json` (412 events).
- **How it works:** Ordered outcomes evaluate `o.if` and `outcomeChance` (`base + scale + conditional bonus`, clamped `[0.01, 0.99]`) until first match, falling back to the last outcome. `applyEffects` mutates stats, inventory, manuals, flags, sects, family, people, statuses, raids, strategies, tournament state, and can trigger immediate `battle` or `queued` follow-up events.
- **Dependencies:** Central hub touching nearly every subsystem.
- **Disposition:** **Port & Improve architecture** (split monolithic `applyEffects` into command/handler registry in `EventResolver` via `EventBus`, keeping JSON event schema 100% compatible).

### 2.6 People, Relationships & Sect Roster
- **What it does:** Manages NPCs (`father`, `mother`, `sibling`, `friend`, `rival`, `mentor`, `pet`, `member`) plus virtual wrappers for `partner` and `child`, text template interpolation (`{name}`, `{he}`, `{rich}`), yearly NPC simulation, and social actions.
- **Where implemented:** `G.people` (`js/people.js:1-386`), `data/people.json`, `data/events/people.json`.
- **How it works:** `yearly()` ages NPCs, removes deceased (penalizing player luck `-2` if `bond >= 60`), advances cultivator NPCs (`npcGrowth`), drifts neglected bonds, and simulates sect roster promotions, backer merit, and new recruits. `actions()` filters relation-specific actions from `data/people.json`.
- **Dependencies:** Depends on `G.paths`, `G.sects`, `G.items`, `G.cond`, `G.family`. Used by `engine.js`, `battle.js` (`fightDef`), `chronicle.js`, `ui.js` (`linkify`).
- **Disposition:** **Port & Expand** (preserve social actions, backer/roster logic, and text token substitution; expand in Phase 8 with persistent world locations/NPC schedules).

### 2.7 Family, Genetics, Aging, Death & Heir Legacy
- **What it does:** Handles marriage/partners, genetic inheritance for children, old-age health decline, retirement, death, and continuing as an heir.
- **Where implemented:** `G.family` (`js/family.js:1-125`), `advanceYear` old-age branch & `deathCause` / `retire` / `endLife` (`js/engine.js:312-316, 657-688`), `inherit` (`js/state.js:81-92`).
- **How it works:** Old age triggers at `age > lifespan * 0.8` (`oldAge.start`), draining health yearly unless mitigated by `vitality`. Death or retirement (`age >= 30` with children) computes `karmaGain` and stores `meta.karma`. Continuing as an heir transfers blended genetics, inherited talents, capped gold, best manual/method, heirloom item (on retirement), and surviving family.
- **Dependencies:** `G.state`, `G.engine`, `G.people`, `G.paths`, `G.items`, `G.talents`.
- **Disposition:** **Port & Preserve** (core life-sim identity; expand in Phase 9 with multi-life legacy records).

### 2.8 Sects, Missions, Contracts & Estate
- **What it does:** 7 joinable sects with auditions, 7 ranks, yearly stipends, compulsory/optional missions, promotion trials, contract terms/renegotiation, and personal land/disciples.
- **Where implemented:** `G.sects` (`js/sects.js:1-125`), `G.tournament` contract logic (`js/tournament.js:14-171`), `dutyPenalty`, `estateYearly`, `doMission`, `promotionTrial` (`js/engine.js:259-293, 483-525`); `data/sects.json`, `data/missions.json`.
- **How it works:** Yearly board generates 3–6 missions; `dutiesFor` (1–3) are compulsory. Missing them triggers escalating `dutyPenalty` up to expulsion at streak 7. Promotion requires merit + realm + trial roll.
- **Dependencies:** `G.paths` (`makeCommon`), `G.people` (`sectRoster`), `G.tournament`, `G.cond`, `G.items`.
- **Disposition:** **Port & Expand** (preserve ranks, duty escalation, contracts, and missions; integrate into Phase 7 sect locations/politics).

### 2.9 Age-18 Tournament & Cast
- **What it does:** Mandatory/automatic age-18 bracket for sectless characters, introducing 5 persistent cast NPCs and generating recruiter contract offers.
- **Where implemented:** `G.tournament` (`js/tournament.js:1-203`), `makeCast` (`js/people.js:81-98`), `data/events/tournament.json`.
- **How it works:** `step()` drives 3–5 rounds (`tf_<role>_a/b`, `ti_*` interludes, `tourney_end1-5`). `scout()` evaluates 7 sect-specific preference weights (`FAVOR`) to produce up to 4 offers (`standard`/`fair`/`elite`).
- **Dependencies:** `G.people`, `G.sects`, `G.talents`, `G.paths`, `G.cond`, `G.items`.
- **Disposition:** **Port & Preserve** (strong narrative anchor for early-adult life).

### 2.10 Inventory, Equipment, Refining, Sets & Pill Toxin
- **What it does:** Item storage, 6-slot equipment, modifiers, +0–+5 refining, 3 set bonuses, item comparison, selling, and pill overdose toxin.
- **Where implemented:** `G.items` (`js/items.js:1-117`), `addToxin`, `useItem`, `equipItem`, `refineItem`, `sellItem`, `equipBest`, `buyItem` (`js/engine.js:563-654`); `data/items.json`; `data/balance.json`.
- **How it works:** `refineMult = 1 + 0.12 * level`; sets activate at 2 and 3 worn pieces; pills add `tox` (decays `-8/yr`, damages at 70+, lethal risk at 100+).
- **Dependencies:** `G.items.mod` is the central modifier hub for almost every system.
- **Disposition:** **Port & Expand** (preserve refining, sets, toxin; add crafting/alchemy/forging in Phase 6).

### 2.11 Turn-Based Combat & Strategies
- **What it does:** Turn-based RPG combat using skills built from player manuals and enemy moves/methods, plus conditional combat strategies.
- **Where implemented:** `G.battle` (`js/battle.js:1-459`), `finishBattle` (`js/engine.js:405-428`), `G.strategies` (`js/strategies.js:1-74`), `data/enemies.json`, `data/strategies.json`, `data/skillfx.json`.
- **How it works:** Builds `skillOf` objects with 29 riders (`R`) and AI (`autoChoice` / `foeChoice`). Currently always auto-played (`G.battle.auto(p)`), though `battle.act()` supports turn-by-turn actions (`strike`, `defend`, `skill`, `item`, `flee`). Strategies apply conditional modifiers (`turnMax`, `hpBelow`, `foeStronger`, etc.) and gain XP per battle.
- **Dependencies:** `G.paths`, `G.items`, `G.strategies`, `G.people`, `G.cond`, `G.engine`.
- **Disposition:** **Port & Redesign/Expand** (keep skill/rider/strategy math for auto-resolve or tactical fallback, while Phase 5 builds real-time/responsive Godot combat arena per Master Brief).

### 2.12 Dungeon Raids & Other-World Gates
- **What it does:** Multi-floor risk-reward delves (`fight`, `trap`, `treasure`, `shrine`, `boss`) with press/retreat choice.
- **Where implemented:** `G.raids` (`js/raids.js:1-153`), `data/dungeons.json`, `data/events/raids.json`.
- **How it works:** Generates `floors[0..1]` rooms ending with `boss`. Loot accumulates in `p.raid.loot` and is only paid out on `retreat()` or `complete()`; `fail()` forfeits loot and may inflict `d.status`.
- **Dependencies:** `G.battle`, `G.engine`, `G.items`, `G.status`, `G.cond`.
- **Disposition:** **Port & Expand** (can evolve into playable Phase 4/5 dungeon exploration zones while preserving quick-delve option).

### 2.13 Spare-Time Activities (`Do`), Talents & Status Effects
- **What it does:** 70 yearly spare-time/sect-affair actions (`G.activities`, `js/activities.js`), 16 inborn talents (`G.talents`, `js/talents.js`), and 12 curable/escalating afflictions (`G.status`, `js/status.js`).
- **Where implemented:** `js/activities.js`, `js/talents.js`, `js/status.js` + matching `data/*.json`.
- **Dependencies:** `G.cond`, `G.items`, `G.sects`, `G.paths`, `G.engine`.
- **Disposition:** **Port & Preserve** (vital life-sim breadth; talent/status hooks integrate directly into Phase 1–3).

### 2.14 System Quests, Achievements, Karma Tree & World Chronicle
- **What it does:** Timed System quests (`G.quests`), 68 permanent achievements (`G.achievements`), 16-node Karma reincarnation tree (`G.karma`), and yearly contextual world news (`G.chronicle`).
- **Where implemented:** `js/quests.js`, `js/achievements.js`, `js/karma.js`, `js/chronicle.js` + matching `data/*.json`.
- **Dependencies:** `G.cond`, `G.state`, `G.people`, `G.sects`, `G.settings`.
- **Disposition:** **Port & Preserve** (`WorldSimulator` in Godot can subsume `G.chronicle` and `G.people.yearly`).

### 2.15 Save System, Settings & Audio
- **What it does:** Auto-saves `p` + `meta`, exports/imports JSON saves, normalizes legacy saves, persists settings, and synthesizes SFX/music via Web Audio API.
- **Where implemented:** `js/state.js`, `js/settings.js`, `js/audio.js`, `js/ui.js`.
- **Disposition:** **Replace platform layer, Port schema** (replace `localStorage` & Web Audio with Godot `FileAccess`/`user://` `SaveManager` + `AudioStreamPlayer`; keep save compatibility/import adapter for v1 JSON exports).

### 2.16 Orphaned Legacy System (DO NOT PORT)
- **What it is:** `js/techniques.js` and `data/techniques.json` (pre-v0.21 `arts`/`tech` system).
- **Verified evidence:** Not referenced in `index.html`, `sw.js`, `tools/build.js`, `tools/simulate.js`, or `tools/battle-sim.js`. Legacy saves using `p.tech` are migrated by `migrateArts()` (`js/state.js:95-110`) into `p.paths`.
- **Disposition:** **Remove / Do Not Port** (preserve only the `p.tech -> p.paths` save migration rule if importing legacy web saves).
