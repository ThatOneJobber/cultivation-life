# Existing Features Inventory — Cultivation Life (v0.22.0)

**Audit Date:** 2026-12-12  
**Source of Truth:** Direct inspection of `js/*.js`, `data/*.json`, `data/events/*.json`, `index.html`, and `css/style.css`.

> **Note:** Where `README.md` differs from actual data files (e.g., `README.md` mentions 63 feats vs. 68 in `data/achievements.json`), the verified file data is reported below.

---

## 1. Data & Content Scale (Verified Counts)

| Content Domain | File(s) | Verified Count / Structure |
|---|---|---|
| **Cultivation Realms** | `data/realms.json` | **11 realms** (Mortal -> True Immortal), each displayed as Early/Middle/Late/Peak (`js/ui.js:149-154`) |
| **Spiritual Roots** | `data/roots.json` | **6 roots** (Fire, Water, Wood, Metal, Earth, Heavenly) |
| **Life Events** | `data/events/*.json` | **412 events** across **34 files** (includes childhood, life, sect, tournament, story chains, raids, missions) |
| **Cultivation Manuals & Paths** | `data/paths.json` | **107 manuals** (`17 base`, `16 evolved`, `6 hybrid`, `68 method`) + dynamic per-character `common` sect manuals (`js/paths.js:281-293`) |
| **Manual Skills** | `data/skills.json`, `data/skillfx.json` | **2,493 skills** across manuals/ranks, using **29 distinct battle effect riders** (`fx`) |
| **Items & Equipment** | `data/items.json` | **67 items** (**27 consumables**, **40 equipment** across 6 slots & 3 equipment sets) |
| **Sects & Missions** | `data/sects.json`, `data/missions.json` | **7 sects** (7 ranks each = 49 rank definitions), **31 sect missions** |
| **Enemies** | `data/enemies.json` | **33 enemy archetypes** across beasts, humans, spirits, constructs, etc. |
| **Dungeons & Gates** | `data/dungeons.json` | **11 dungeons** (**6 local dungeons** + **5 other-world gates**) |
| **Battle Strategies** | `data/strategies.json` | **20 strategies** (Chinese & European traditions) |
| **System Quests** | `data/quests.json` | **27 quests** |
| **Inborn Talents** | `data/talents.json` | **16 talents** (common, rare, epic, legendary) |
| **Status Effects** | `data/status.json` | **12 afflictions** across severity 1–3 with item/path/service cures & escalation |
| **Do Activities** | `data/activities.json` | **70 activities** across **7 groups** (`Wilderness`, `Town`, `Love`, `Shops`, `Dark deeds`, `Talent`, `Sect`) |
| **People & Pets** | `data/people.json` | **10 relation types**, **10 personality traits**, **6 pet species** |
| **Karma Upgrades** | `data/karma.json` | **16 nodes** (`4 trunk`, `4 good`, `4 evil`, `4 neutral`) |
| **Achievements (Feats)** | `data/achievements.json` | **68 achievements** (some `hidden: true`) |
| **World Chronicle** | `data/chronicle.json` | **152 templates** across 5 categories (`world`, `market`, `sect`, `relations`, `life`) |

---

## 2. Verified Player-Facing Features

### 2.1 Character Creation & Origins
- **Point-Buy Character Creator (`js/ui.js:815-871`):** At start of a new non-heir life, player can click **Random life** or spend **20 points** on:
  - Name (blank = random from `data/flavor.json`), Gender (`male`/`female`)
  - Birth family (`commoner` 0 pts, `merchant` 3 pts, `cultivator` 8 pts)
  - Spiritual Root (Random, or specific element; `Heavenly` costs 12 pts)
  - Intelligence & Luck (base 40, adjustable -10 to +30)
  - Starting Talent (Random, or choose from 4 randomly rolled common/rare talents)
- **Random Birth Distribution (`js/state.js:64-78`, `data/paths.json`):** `commoner` (85% share, 3% manual chance), `merchant` (10% share, 18% manual chance, +50–120 gold), `cultivator` (5% share, 55% manual chance, +20–60 gold, +5 intelligence, non-secret clan manual). Commoner/merchant manuals are marked `flags.secret = 0`.

### 2.2 Core Stats & Life Loop
- **Core Stats (`js/state.js:34-39`, `js/conditions.js:37`):** `health` (0–100), `intelligence` (0–100), `luck` (0–100), `karma` (0–100, starts at 50 unless modified by Karma vows), `qi` (unbounded upward until realm `need`), `gold`, `lifespan`, `merit`, `toxin`.
- **Year-by-Year Progression (`js/engine.js:295-343`):**
  - **Age Up:** Advances 1 year, grants passive qi (if `age >= 6` and character has a manual), pays sect stipend, deducts contract dues/oath health, advances partner/NPCs/roster/status/strategies/chronicle, rolls random gate openings, triggers up to 1 main event (90% `balance.eventChance`) plus possible chained second event (35% `secondEventChance`).
  - **Meditate (`js/engine.js:366-383`):** Once per year (`age >= 3`, requires manual), grants burst qi and +1 practice year to manuals; carries 10% (`meditation.riskChance`) qi deviation risk minus `safety`.
  - **Seclude 10 yrs (`js/engine.js:347-364`):** Multi-year fast-forward (1.5x passive qi, 2x manual years/year, 25% event chance/year); halts early on event, death, breakthrough readiness, or health < 30.
- **Breakthroughs (`js/engine.js:24-58, 527-559`):**
  - Requires `qi >= D.realms[p.realm].need`.
  - Automatically consumes highest-bonus `onBreakthrough` pill in inventory (`bestPill`).
  - Chance is capped (`0.9 - 0.05 * realm`, floor `0.35`, overall clamp `0.05`–cap).
  - Failure inflicts guarded HP damage, qi loss (30%–70%), lifespan loss (from realm 2+), and possible Intelligence loss ("heart demon" from realm 4+).

### 2.3 Cultivation Manuals, Skills, Evolution & Hybrids
- **Unified Manual System (`js/paths.js`, `data/paths.json`, `data/skills.json`):**
  - Lifetime cap of **3 manuals** (`p.pathsEver <= 3`, excluding sect `common` manuals).
  - **9 ranks** (`Initiate` -> `Transcendent`), unlocked by cumulative practice years (`tierYears`, 1.5x slower for `method`) and minimum `realm` (`tierRealm`).
  - **Skill choices:** At each rank, player picks 1 (or 2 at ranks 6 and 9) skill from 3 options. Lesser manuals (`method`/`common`) auto-pick; Great manuals (`base`/`evolved`/`hybrid`) present choices in the Manuals tab.
  - **Elemental Affinity:** Matching root multiplies manual mods by `1.3x`; mismatch multiplies by `0.7x`.
  - **Great Manual Features:** Tribulations at ranks 3, 5, 7, 9 (damage, year setback, and `qi_deviation`/`heart_demon` on failure); personality `ethos` tags; secret **evolution** (`evolve.needs` specific skill picks); **hybrid merging** of two rank-5+ manuals at realm 4+ & intelligence >= 65.
  - **Reader-Choosing Manuals (`chosen`):** High-grade (grade 5–6) manuals can refuse characters who fail conditions or luck roll.

### 2.4 Combat & Battle Strategies
- **Turn-Based Auto-Resolved Combat (`js/battle.js`):**
  - Triggered by event outcomes, social duels/assassinations, or dungeon floors (`{ battle: ... }`).
  - Player and enemy skills are built via the exact same `skillOf()` pipeline using **29 riders** (`bleed`, `burn`, `poison`, `lifesteal`, `pierce`, `keen`, `sunder`, `stun`, `drain`, `execute`, `flurry`, `recoil`, `opener`, `desperate`, `mark`, `silence`, `hex`, `reflect`, `riposte`, `cleanse`, `absorb`, `stoneskin`, `regen`, `lifebloom`, `rally`, `haste`, `charge`, `fortune`, `free`).
  - Currently executes automatically (`G.battle.auto(p)` in `engine.js:249` and `raids.js:118`), though manual step API (`act`, `battleAct`) exists in code.
  - Post-battle wounds carry over (`woundShare: 0.6`), and `lethal: true` kills on defeat. Collapsible battle report appears in the log.
- **Battle Strategies (`js/strategies.js`, `data/strategies.json`):** 20 conditional passive combat doctrines (e.g., *Sun Tzu*, *Thirty-Six Stratagems*, *Hannibal*, *Clausewitz*) learned by insight, victory, or study; 1–3 slots unlocked by realm; level up 1–5 with use; individual skills can be toggled off (`skillOff`).

### 2.5 Sects, Missions, Contracts & Estate
- **7 Distinct Sects (`data/sects.json`, `js/sects.js`):** Righteous (`Azure Cloud Sect`, `Heavenly Sword Pavilion`), Demonic (`Blood Moon Sect`, `Shadow Lotus Cult`), Neutral (`Verdant Pill Pavilion`, `Golden Ledger Guild`, `Hundred Beasts Valley`).
- **Auditions, Ranks & Stipends:** Auditions score root, intelligence, luck, manuals, realm, and karma alignment. 7 ranks per sect with merit/realm gates, promotion trials, rank modifiers, one-time rank rewards, yearly gold stipends, and a personal `common` manual on joining.
- **Mission Board & Compulsory Duty (`js/sects.js:84-123`, `js/engine.js:259-277`):** Up to 3–6 missions offered yearly; 1–3 are compulsory (`dutiesFor`). Missing compulsory duties escalates penalties across 7 consecutive years: merit/HP loss -> watchdog event -> public humiliation -> demotion -> expulsion.
- **Age-18 Tournament & Contracts (`js/tournament.js`):** At age 18 (if sectless), 3–5 round tournament against a recurring 5-person cast (`rich`, `bully`, `friend`, `crush`, `genius`). Recruiters score player attributes/placing and offer `standard`, `fair`, or `elite` contracts (years bound, dues %, stipend multiplier, demonic blood-oath health tax, breaking penalties + `hunted` flag). Renegotiation window opens on promotion or contract expiry.
- **Sect Affairs & Estate (`js/activities.js`, `js/engine.js:280-293`):** Sect members gain yearly `affairs` actions and can hold `land` and `disciples` that yield yearly gold/merit and trigger disciple/bandit events.

### 2.6 People, Family, Genetics & Legacy
- **Unified People System (`js/people.js`):** Tracks `father`, `mother`, `sibling`, `friend`, `rival`, `mentor`, `pet`, `member` (sect roster up to 16 NPCs), plus virtual views of `partner` and `child` from `js/family.js`.
- **Social Actions & NPC Progression:** Yearly social action budget; NPCs age, die, cultivate realms, gain methods, drift in bond if neglected, get promoted in sect, and act as `backer`s (granting yearly merit). Clickable NPC names in the life log open their People row.
- **Partner, Genetics & Heirs (`js/family.js`):**
  - Mortal or cultivator partners with hidden/rolled genetics (`root`, `intelligence`, `luck`, `talents`, `look`, `origin`).
  - Up to 3 children blending both parents' stats/roots/talents with prodigy/slow-learner variance.
  - Retire (`age >= 30`, with children) or die and **Continue as child** (inherits root, blended stats, up to 50% gold capped at 200, best great/method manual, and best equipped heirloom on retirement; surviving parent/siblings stay in heir's life).

### 2.7 Dungeons, Gates, Activities, System, Inventory, Karma & Polish
- **Dungeons & Other-World Gates (`js/raids.js`):** Floor-by-floor push-your-luck runs (`fight`, `trap`, `treasure`, `shrine`, `boss`) with press/retreat decisions; 5 gates can randomly open (`0.012`/yr) with special clear rewards.
- **Do Menu (`js/activities.js`):** 3 spare-time activities/year across wilderness, town, romance, specialized shops, dark deeds, and talent-gated actions.
- **The System (`js/quests.js`, `js/ui.js:363-445`):** Toggleable manhwa-style status screen + up to 3 active timed quests with condition/delta goals and failure penalties.
- **Inventory, Refining, Sets & Toxin (`js/items.js`, `js/engine.js:563-654`):** 6 equipment slots (`weapon`, `armor`, `helm`, `boots`, `talisman`, `ring`), +0 to +5 gold refining, 3 multi-piece set bonuses (`Stormcaller`, `Dragonblood`, `Sage's Regalia`), item comparison, selling, `Equip best`, and pill `toxin` overdose mechanic (`>=45` warn, `>=70` HP loss, `>=100` lethal risk).
- **Karma Meta-Progression & Achievements (`js/karma.js`, `js/achievements.js`):** Earn karma on death/retirement + achievements; spend on Trunk (`Roots of Fate`) + 1 exclusive Vow branch (`Righteous`, `Wicked`, `Balance`) with conditional `mods`, permanent `always` costs, `flow` multipliers, and 75%-loss respec.
- **World Chronicle & Audio/PWA (`js/chronicle.js`, `js/audio.js`, `sw.js`):** Yearly contextual world/market/sect/NPC flavor log driven by drifting `p.world` state; procedural Web Audio SFX + karma-reactive generative music; offline PWA install + JSON save export/import.
