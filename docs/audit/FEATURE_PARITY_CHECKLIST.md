# Feature Parity Checklist — Cultivation Life

**Audit Date:** 2026-12-12  
**Purpose:** Track every verified feature and content dataset from the v0.22.0 web game through the Godot 4 migration phases.  
**Initial Status:** All items are `NOT STARTED` in Godot (audited from existing JS/JSON implementation).

---

## Legend
- **Action:** `Port` (keep rules faithfully), `Port + Decouple` (keep rules, refactor architecture), `Expand` (keep core + add RPG depth), `Replace` (new Godot implementation), `Drop` (obsolete/orphaned).
- **Target Phase:** Phase 0–10 per `CULTIVATION_LIFE_ANTIGRAVITY_PACK.md` Part 5.

---

## 1. Core Architecture & Platform

| ID | Feature / Component | Source Evidence | Action | Target Phase | Godot Status |
|---|---|---|---|---|---|
| ARC-01 | Project bootstrap & Main Menu | `index.html`, `js/main.js`, `js/ui.js:init` | Replace | Phase 0 | NOT STARTED |
| ARC-02 | GameState (`p` + `meta` lifecycle) | `js/state.js` | Port + Decouple | Phase 0 | NOT STARTED |
| ARC-03 | TimeManager (yearly tick & seclusion) | `js/engine.js:advanceYear,seclude,ageUp` | Port + Decouple | Phase 0 / 1 | NOT STARTED |
| ARC-04 | EventBus & Command pattern | Missing in JS (implicit calls) | New (Replace) | Phase 0 | NOT STARTED |
| ARC-05 | SaveManager (versioned saves + backups) | `js/state.js:save,load,exportSave,importSave` | Replace + Port Schema | Phase 0 | NOT STARTED |
| ARC-06 | Legacy v1 Web Save Importer | `js/state.js:normalize,migrateArts` | Port | Phase 0 / 1 | NOT STARTED |
| ARC-07 | ContentRegistry & JSON validation | `tools/build.js`, `data/*.json` | Port Validator | Phase 0 | NOT STARTED |
| ARC-08 | Condition DSL (`!name:arg op num`) | `js/conditions.js` (`42+` vars, `11` special tests) | Port | Phase 1 | NOT STARTED |
| ARC-09 | ModifierAggregator (`power`, `guard`, etc.) | `js/items.js:mod` (`10` `MOD_KEYS` + caps) | Port + Decouple | Phase 1 | NOT STARTED |
| ARC-10 | Settings (`sound`, `music`, `textSize`, `system`) | `js/settings.js` | Replace | Phase 0 / 10 | NOT STARTED |
| ARC-11 | Seeded RNG & headless balance simulator | `js/util.js`, `tools/simulate.js`, `tools/battle-sim.js` | Port | Phase 1 / 2 | NOT STARTED |

---

## 2. Life Simulation & Character Progression

| ID | Feature / Component | Source Evidence | Action | Target Phase | Godot Status |
|---|---|---|---|---|---|
| LIF-01 | Random birth (roots, backgrounds, secret manuals) | `js/state.js:newLife,rollBackground`, `data/roots.json` (6), `data/paths.json` | Port | Phase 1 | NOT STARTED |
| LIF-02 | Point-buy Character Creator (20-pt pool) | `js/ui.js:openCreator` | Port + Data-drive | Phase 1 | NOT STARTED |
| LIF-03 | 5 Core Stats + clamping + UI flash | `js/state.js`, `js/ui.js` (`health`, `intelligence`, `luck`, `karma`, `qi`) | Port | Phase 1 | NOT STARTED |
| LIF-04 | 11 Realms + Early/Mid/Late/Peak display | `data/realms.json`, `js/ui.js:realmLabel` | Port | Phase 1 / 2 | NOT STARTED |
| LIF-05 | Passive Qi, Meditate (risk/deviation), Seclude (10 yrs) | `js/engine.js:passiveQi,meditate,seclude` | Port | Phase 1 / 2 | NOT STARTED |
| LIF-06 | Breakthroughs (pill auto-use, cap, HP/Qi/lifespan/heart demon fail) | `js/engine.js:breakthrough,breakChance` | Port | Phase 2 | NOT STARTED |
| LIF-07 | Old-age decline (`age > 0.8 * lifespan`) & death causes | `js/engine.js:advanceYear,deathCause,endLife` | Port | Phase 1 / 9 | NOT STARTED |
| LIF-08 | Voluntary Retirement (`age >= 30`, with child) | `js/engine.js:retire` | Port | Phase 1 / 9 | NOT STARTED |
| LIF-09 | 16 Inborn Talents & rarity/inheritance | `js/talents.js`, `data/talents.json` | Port | Phase 1 | NOT STARTED |
| LIF-10 | 12 Status Effects (resistance, yearly cost, cure, escalation) | `js/status.js`, `data/status.json` | Port | Phase 2 | NOT STARTED |
| LIF-11 | 70 Spare-time Activities (`Do` menu, 3/yr + Sect affairs) | `js/activities.js`, `data/activities.json` | Port | Phase 1 / 4 | NOT STARTED |

---

## 3. Cultivation Manuals & Skills

| ID | Feature / Component | Source Evidence | Action | Target Phase | Godot Status |
|---|---|---|---|---|---|
| CUL-01 | 107 Manuals (`17 base`, `16 evolved`, `6 hybrid`, `68 method`) | `data/paths.json`, `js/paths.js` | Port | Phase 2 | NOT STARTED |
| CUL-02 | Lifetime cap of 3 manuals + personal sect `common` manual | `js/paths.js:whyNot,makeCommon` | Port | Phase 2 | NOT STARTED |
| CUL-03 | 9 Ranks (`Initiate`–`Transcendent`) & elemental affinity (`1.3x`/`0.7x`) | `js/paths.js:targetTier,tierMult` | Port | Phase 2 | NOT STARTED |
| CUL-04 | 2,493 Skills & per-rank skill selection UI | `data/skills.json`, `js/paths.js:pick,settle` | Port | Phase 2 | NOT STARTED |
| CUL-05 | Tribulations at ranks 3, 5, 7, 9 | `js/paths.js:tribulation,trialChance` | Port | Phase 2 | NOT STARTED |
| CUL-06 | Manual Ethos personality traits (`ethos:*`) | `js/paths.js:refreshEthos`, `data/paths.json` | Port | Phase 2 / 3 | NOT STARTED |
| CUL-07 | Hidden Manual Evolution (`evolve.needs`) | `js/paths.js:afterTier` | Port | Phase 2 | NOT STARTED |
| CUL-08 | Hybrid Merging (2 rank-5+ manuals at realm 4+, Int >= 65) | `js/paths.js:mergeOptions,merge` | Port | Phase 2 | NOT STARTED |
| CUL-09 | Legacy `techniques.js` / `data/techniques.json` | Orphaned v0.20 files | Drop | N/A | N/A (Drop) |

---

## 4. Events, People, Family, Sects & Narrative

| ID | Feature / Component | Source Evidence | Action | Target Phase | Godot Status |
|---|---|---|---|---|---|
| EVT-01 | 412 Events across 34 JSON files + outcome/scale/bonus/queued | `data/events/*.json`, `js/engine.js` | Port | Phase 1 / 3 | NOT STARTED |
| EVT-02 | People System (family, friends, rivals, mentors, pets, cast) | `js/people.js`, `data/people.json` | Port + Expand | Phase 3 / 8 | NOT STARTED |
| EVT-03 | Log NPC name linkification & `{name}/{he}/{rich}` tokens | `js/people.js:fill`, `js/ui.js:linkify` | Port | Phase 3 | NOT STARTED |
| EVT-04 | Partner genetics, 3-child blending & heir continuation | `js/family.js`, `js/state.js:inherit` | Port | Phase 1 / 9 | NOT STARTED |
| EVT-05 | 7 Sects, auditions, 7 ranks, stipends, rewards | `js/sects.js`, `data/sects.json` | Port + Expand | Phase 7 | NOT STARTED |
| EVT-06 | 31 Sect Missions & escalating compulsory duty penalty | `data/missions.json`, `js/sects.js`, `js/engine.js:dutyPenalty` | Port | Phase 7 | NOT STARTED |
| EVT-07 | Sect Estate (`land`, `disciples` yearly payout & incidents) | `js/engine.js:estateYearly` | Port | Phase 7 | NOT STARTED |
| EVT-08 | Age-18 Tournament bracket, cast, recruiter scouting & contracts | `js/tournament.js`, `data/events/tournament.json` | Port | Phase 3 / 7 | NOT STARTED |
| EVT-09 | Contract expiry & promotion renegotiation | `js/tournament.js:negotiate` | Port | Phase 7 | NOT STARTED |
| EVT-10 | System Status Window & 27 timed Quests | `js/quests.js`, `data/quests.json`, `js/ui.js:renderSystem` | Port | Phase 1 / 3 | NOT STARTED |
| EVT-11 | World Chronicle (152 templates + drifting world state) | `js/chronicle.js`, `data/chronicle.json` | Port + Expand | Phase 3 / 8 | NOT STARTED |

---

## 5. Combat, Dungeons, Inventory & Meta-Progression

| ID | Feature / Component | Source Evidence | Action | Target Phase | Godot Status |
|---|---|---|---|---|---|
| CMB-01 | 33 Enemy archetypes & `skillOf` 29-rider engine | `js/battle.js`, `data/enemies.json`, `data/skillfx.json` | Port (Auto) + Expand (Real-Time) | Phase 5 | NOT STARTED |
| CMB-02 | 20 Battle Strategies & `skillOff` toggles | `js/strategies.js`, `data/strategies.json` | Port / Adapt | Phase 5 | NOT STARTED |
| CMB-03 | 11 Dungeons & Other-World Gates (6 local, 5 gates) | `js/raids.js`, `data/dungeons.json` | Port + Expand | Phase 4 / 5 | NOT STARTED |
| INV-01 | 67 Items (27 consumables, 40 equipment, 6 slots, Market) | `js/items.js`, `data/items.json` | Port | Phase 1 / 6 | NOT STARTED |
| INV-02 | Equipment refining (+0–+5), 3 gear sets, comparison, Equip Best | `js/items.js`, `js/engine.js:refineItem,sellItem,equipBest` | Port | Phase 6 | NOT STARTED |
| INV-03 | Pill Toxin accumulation, decay (`-8/yr`), overdose death | `js/engine.js:addToxin,advanceYear` | Port | Phase 2 / 6 | NOT STARTED |
| MET-01 | Karma Tree (16 nodes, 3 exclusive vows, `flow`, respec) | `js/karma.js`, `data/karma.json` | Port | Phase 1 / 9 | NOT STARTED |
| MET-02 | 68 Achievements (Feats, hidden flags, karma rewards) | `js/achievements.js`, `data/achievements.json` | Port | Phase 1 / 9 | NOT STARTED |
| POL-01 | Interactive Help / Tutorial (22 pages) | `js/help.js` | Replace | Phase 10 | NOT STARTED |
| POL-02 | Audio SFX & karma-reactive music | `js/audio.js` | Replace | Phase 10 | NOT STARTED |
