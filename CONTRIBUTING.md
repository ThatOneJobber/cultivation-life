# Contributing

Thank you for helping! The easiest and most valuable contribution is **writing events**. You only need a text editor.

## Quick start

1. Edit or add a file in `data/events/`. You can do this right on github.com (pencil icon), with no tools installed.
2. Run `node tools/build.js`. It tells you exactly what is wrong, if anything. *(If you edited on github.com you can skip this: the **Build data bundle** workflow runs the same check and rebuilds `data/bundle.js` automatically. Its result shows in the Actions tab and on your pull request.)*
3. Open `index.html` and play until your event appears.
4. (Optional) Run `node tools/simulate.js 500` to check you did not break the balance.

## An event, step by step

```json
{
  "id": "find_cave",
  "text": "You discover a hidden cave humming with spiritual energy.",
  "minAge": 10,
  "weight": 4,
  "if": ["luck>=25"],
  "choices": [
    {
      "label": "Enter the cave",
      "outcomes": [
        {
          "chance": 0.3,
          "scale": { "luck": 0.005 },
          "text": "Inside you find a pool of spirit liquid!",
          "effects": { "qi": { "base": 20, "perRealm": 25 }, "luck": 2 }
        },
        {
          "text": "A beast lairs inside and mauls you.",
          "effects": { "health": -25 }
        }
      ]
    },
    {
      "label": "Walk away",
      "outcomes": [ { "text": "Discretion is the better part of valor." } ]
    }
  ]
}
```

### Event fields

| Field | Meaning |
|---|---|
| `id` | Unique, lowercase letters/numbers/underscores. |
| `text` | What the player reads. |
| `minAge` / `maxAge` | Age range the event can appear in. |
| `minRealm` / `maxRealm` | Realm index range (0 = Mortal, 1 = Qi Condensation, ...). See `data/realms.json`. |
| `weight` | Relative selection weight after the yearly event opportunity succeeds and eligibility checks pass. Higher means more likely than other eligible events (typical: 2 rare, 5 common); `0` disables random selection but scripted follow-ups can still call the event. |
| `pacing` | Optional `{ "hardship": 0..3, "cooldownYears": 0..50 }` metadata. Hardship-tagged events add that many points to the life’s recent-hardship score when shown. Actual losses add more; the score decays each year and temporarily reduces weights of other hardship-tagged events. A cooldown prevents the same event from random selection for that many years after it fires. |
| `pool` | Optional storylet pool override. By default the event file's pool is assigned from `balance.storylets.filePools`; active pools compete by `poolWeights`, so large files do not win just because they contain more events. |
| `salience` | Optional integer 0..5 for editorial importance. Eligible condition count and age/realm/relationship bounds add bounded specificity; usually the highest-salience event in the chosen pool wins, with a configurable lower-ranked exploration chance. Existing event `weight` resolves selection within the chosen salience rank. |
| `once` | `true` means it can happen only once per life. |
| `if` | List of conditions that must all be true (see below). |
| `choices` | The buttons the player can press. |

`weight` controls the mix of events, while `eventChance` in `data/balance.json` controls whether a normal age-up offers an event at all (`seclusion.eventChance` controls secluded years). These are separate knobs; the yearly gate is not a per-event mean-time-to-happen promise. Per-event MTTH is intentionally not added: independent event clocks would replace the shared yearly opportunity gate and change the overall event rate. A pacing example:

Events are storylets: their `if`, age/realm bounds and `with` requirements define eligibility. Eligible events are grouped into narrative pools configured in `balance.storylets`. The engine first selects one active pool using its configured pool weight, then favors the most salient/specific event in that pool. The bounded exploration chance keeps lower-salience ambient scenes in rotation. Forced and queued events bypass this ranking. Run `node tools/simulate.js 200 --seed=5 --storylets` to see selected pools, salience ranks and events that were never selected in that sample.

```json
"pacing": { "hardship": 2, "cooldownYears": 5 }
```

Hardship is life-local and resets for heirs/rebirths. The default storyteller settings in `data/balance.json` cap the score at 6, decay it by 1 per year, and keep hardship-event weight at least 25% of its base value. Forced/scripted events still fire, while the random second-event draw uses the same cooldown and hardship-adjusted weights as the yearly draw.

### Choices

Each choice has a `label`, optional `if` (the button is greyed out unless true, good for "costs 10 gold"), and a list of `outcomes`.

### Outcomes

Outcomes are tried **in order**. The first one whose `if` holds and whose `chance` roll succeeds is used. So:

- An outcome with `"chance": 0.7` happens 70% of the time.
- The **last outcome must have no `chance` and no `if`**. It is the fallback.
- `"scale"` adjusts the chance by the player's stats: `"scale": { "luck": 0.005 }` adds 0.5% per point of luck. Names: `health intelligence luck karma gold qi power age realm`. Use `"power": 0.01` on fights so a weapon helps (each point of power adds 1%).
- `"bonus"` adds to the chance when a condition holds: `"bonus": [ { "if": ["root:Fire"], "add": 0.15 } ]`.

### Effects

Inside an outcome's `"effects"`:

| Key | Meaning |
|---|---|
| `health`, `intelligence`, `luck`, `karma` | Change a stat (kept between 0 and 100). |
| `qi`, `gold` | Change the amount (never below 0). |
| `lifespan` | Change how many years the character can live. |
| `learnPath` | Teach a path or method: an id `"blazing_palm"`, a list of ids, `"random"`, or a spec `{ "grade": [1, 2], "type": "attack", "method": true }` (`method: true` only picks methods, `noMethod: true` excludes them). Grades that "choose their reader" may refuse the player. |
| `battle` | Start a turn-based fight (see **Battles** below). It should be the only thing in an outcome's effects besides `win`/`lose`/`flee` text. |
| `forgetPath` | Remove paths or methods: `"all"` or `["id"]`. Use it when a manual is stolen or sold. |
| `items` | Give or take items: `{ "healing_pill": 2 }` gives two, `{ "antidote": -1 }` removes one. Ids come from `data/items.json`. |
| `setFlags` | List of story flags to set, e.g. `["savedStranger"]`. |
| `sect` | Join a sect, e.g. `"Azure Cloud Sect"` (names come from `data/sects.json`). You start at its lowest rank. Joining a different sect resets your rank. |
| `partner` | `"mortal"` or `"cultivator"` gives the player a partner (ignored if they already have one). A cultivator partner lives much longer. |
| `bond` | Change the partner bond (0-100). Ignored with no partner. Put it in the same outcome as `partner` to start higher. |
| `child` | `true` adds a child (up to 3). |
| `trainChild` | Raise the talent of the least talented child by this amount. Heirs get a bonus from talent. |
| `losePartner` | `true` removes the partner (for example, a death in an event). |
| `leaveSect` | `true` leaves the current sect and loses rank and merit. |
| `merit` | Change merit with your sect (ignored if you are in no sect). Same number formats as below. |
| `die` | Kill the character with this cause of death, e.g. `"Died of poisoning"`. |

A number can be written four ways:

- `-15` a fixed number
- `[5, 15]` a random number between 5 and 15
- `{ "base": 20, "perRealm": 25 }` scales with the player's realm (20 at Mortal, 45 at Qi Condensation, ...)
- `"-all"` removes everything (gold and qi only)

Armor reduces any negative `health` effect an event deals, so write damage as plain numbers and the game applies the armor.

### Conditions (`"if"`)

| Condition | True when |
|---|---|
| `"luck>=25"`, `"gold>=10"`, `"qi>30"` | A stat or number passes the comparison. Operators: `>= <= > < == !=` |
| `"ageRatio>0.7"` | Age divided by lifespan (0.7 = in the last 30% of life). |
| `"flag:hasRival"` | A story flag has been set. |
| `"!flag:hasRival"` | ...has NOT been set. Put `!` in front of anything to negate it. |
| `"since:master>=5"` | At least 5 years have passed since that flag was set. |
| `"sect"` / `"!sect"` | In any sect / in no sect. |
| `"sect:Azure Cloud Sect"` | In that specific sect. |
| `"partner"` | Has a partner. Also `"partner:mortal"` and `"partner:cultivator"`. |
| `"bond>=40"`, `"children<3"`, `"partnerAge<=50"`, `"generation>=2"` | Family numbers. `generation` is 1 for a first life, higher for heirs. |
| `"rank>=2"` | Sect rank, 0 being the lowest. `"rank>=1"` is also a quick way to say "in a sect and promoted at least once". |
| `"merit>=100"` | Merit earned with the current sect. |
| `"root:Fire"` | Spiritual root is Fire. |
| `"path:blazing_palm"` | The player holds that path or method (use `!path:...` for "does not"). |
| `"item:antidote"` | The player owns at least one Antidote. Also `"item:healing_pill>=3"`. Great for "use your item" choices. |

## Items (`data/items.json`)

Two kinds. Items with a `price` are sold in the market, and the rest can only be found in events.

```json
{ "id": "healing_pill", "name": "Healing Pill", "type": "consumable",
  "desc": "Restores 25 health.", "use": { "health": 25 }, "price": 25 }

{ "id": "iron_sword", "name": "Iron Sword", "type": "equipment", "slot": "weapon",
  "desc": "+6 power in fights.", "mods": { "power": 6 }, "price": 80 }
```

- **Consumables** can have `use` (effects applied when the player taps Use; same numbers as event effects, supporting `health`, `hearts`, `intelligence`, `luck`, `karma`, `looks`, `social`, `charisma`, `ruthlessness`, `detachment`, `influence`, `proficiency`, `river`, `steel`, `body`, `mind`, `qi`, `lifespan` and `detox`) or `onBreakthrough` (a bonus chance, used up automatically on a breakthrough attempt). A consumable with neither, like the Antidote, is only used by events through `"item:..."` choices.
- **Equipment** goes in the `weapon`, `armor`, `helm`, `boots`, `talisman` or `ring` slot and gives `mods`: `power`, `guard` (max 0.6), `regen`, `qiMult`, `breakBonus`, `luck`, `intelligence`, `meditation`, `safety`, `vitality`, `looks`, `body`, `mind`, `charisma`, `social`, `river`, `steel`, `ruthlessness`, `influence`, `proficiency`.
- `minRealm` (optional) is the realm index needed to buy a market item. Items without a `price` are only found in events, which is how to make rare treasure.
- Write a clear `desc`. It is what the player reads.

## Sects and missions (`data/sects.json`, `data/missions.json`)

A sect has a `name` (letters, numbers and spaces only), `alignment` (`righteous`, `demonic` or `neutral`), a `desc`, and a list of `ranks`, lowest first:

```json
{ "name": "Inner Disciple", "merit": 150, "minRealm": 1, "stipend": 2,
  "mods": { "guard": 0.05 },
  "reward": { "text": "The sect issues you an inner disciple's kit.",
              "effects": { "items": { "healing_pill": 2 }, "qi": 30 } } }
```

- `merit` is the total merit needed (the first rank needs 0, and each rank needs more than the one before). `minRealm` is the realm index required too.
- `stipend` is the gold paid every year. `mods` uses the same bonus keys as equipment and apply only while the rank is held. `reward` uses normal effects and is given when promoted.
- A new sect needs recruiting. Use the **audition** effect in an event outcome: `"audition": "Your Sect"` (or `{ "sect": "Your Sect", "bonus": 0.2 }`). The recruiter judges the player (root, intelligence, luck, methods, realm, karma against the sect's `alignment`, earlier refusals) using `balance.json` `sect.audition`; see `recruiters_visit` in `data/events/sect-life.json`.
- Joining fills the sect with disciples (`balance.json` `sect.roster`): people of every rank, with realms and methods, who grow, get promoted and die. Their interactions are the `member` actions in `data/people.json`; use `rankGap` (their rank minus yours) in conditions, and `with: { rel: "member" }` in events.

A mission is a job from the yearly board (up to `missionsPerYear`, one of them compulsory), with outcomes written just like an event choice:

```json
{ "id": "escort_caravan", "name": "Escort a Caravan", "risk": "medium", "weight": 5, "minRealm": 1,
  "desc": "Guard a merchant caravan across bandit country.",
  "outcomes": [
    { "chance": 0.7, "scale": { "power": 0.01 }, "text": "The bandits think twice.",
      "effects": { "merit": { "base": 20, "perRealm": 8 }, "gold": 25 } },
    { "text": "An ambush!", "effects": { "merit": 8, "health": -20 } }
  ] }
```

- `risk` is `low`, `medium` or `high` (shown to the player). `sects` (optional) restricts it to those sects, `minRank` and `minRealm` limit who sees it, and `if` takes the usual conditions.
- Missions do not use up the year and give no random event of their own. Merit from missions is scaled by `sect.missionMerit`. Keep merit rewards roughly: low 8-12, medium 20-25, high 40-55 (plus `perRealm`).
- **Interactive, long missions**: instead of `outcomes`, give `"event": "mi_your_chain_1"` (and `"long": true`). Mission events live in `data/events/sect-life.json` with `"mission": true` (so they never appear as random events) and chain with the effect `"next": "next_event_id"`, which works inside battle `win`/`lose` effects too. See `escort_pilgrims`.
- The build checks that every sect has at least two missions at every rank.

## Battles (`data/enemies.json`)

An outcome can start a fight with `battle`. The player's paths and methods become their skills, and the enemy fights with the arts and `moves` listed in `data/enemies.json`:

```json
{ "text": "The wolf lunges.",
  "effects": { "battle": {
    "enemy": "wolf",                      // an id, a list of ids, or { "kind": "beast", "offset": 0 }
    "lethal": false,                      // true: losing means death
    "canFlee": true,
    "realm": 0, "relative": false,        // relative: enemy realm = yours + realm
    "win":  { "text": "You drive it off.", "effects": { "karma": 2 } },
    "lose": { "text": "It leaves you bleeding.", "effects": { "gold": -5 } },
    "flee": { "text": "You run." } } } }
```

- `{ "kind": "beast", "offset": 0 }` picks the enemy of that kind closest to your realm (plus offset), so one event stays fair from realm 0 to realm 9.
- Do not put `health` in win or lose effects: battle wounds already carry over to your health.
- Each enemy may list `loot`, which is paid automatically on a win.
- Enemy fields: `kind`, `realm`, `hp` and `dmg` (multipliers), `power`, `guard` (0 to 0.6), `methods` (ids of methods in `data/paths.json`), `moves` (natural attacks: `{ "name": "bites", "mult": 1, "cost": 0, "stun": 0.2, "crit": 0.2, "pierce": true }`) and `intro`.
- To check the balance after you add an enemy: `node tools/battle-sim.js --kit=good --enemy=your_id`. Aim for about 90% wins for weak foes, 70% for ordinary ones, 50% for elites and 35% for bosses with a character whose arts match their realm.

## People (`data/people.json`)

Everyone around you besides the partner and children is stored in `p.people`; partner and children appear through the same interface. `data/people.json` holds name pools, traits, pets, `config`, and the **social actions** per relation (`father`, `mother`, `sibling`, `partner`, `child`, `friend`, `rival`, `mentor`, `pet`). An action has `id`, `label`, optional `desc`, `if`, `gold` or `item` (the cost) and ordinary `outcomes`. An outcome may add an `"npc"` object that changes the person: `bond`, `talent`, `level`, `realm`, `die` (cause), `leave`, `rel` (friend/rival/mentor), `setFlags`, `teach`, `cultivator`.

Events can be about a person with a `with` clause:

```json
{ "id": "friend_in_danger", "text": "{name} stumbles to your door, bloodied.",
  "with": { "rel": "friend", "if": ["npcBond>=25"] }, "choices": [ ... ] }
```

- `rel` is one relation, a list, `"parent"` or `"any"`. The event is only eligible when such a person exists; one is picked at random.
- Text, labels and outcome texts may use `{name}`, `{he}`, `{him}`, `{his}`.
- Conditions: `npc:cultivator|male|female|old|young|<trait>`, `npcBond`, `npcAge`, `npcRealm`, `npcLevel`, `npcArts`, `npcTalent`, plus counts `friends`, `rivals`, `pets`, `siblings`, `mentors`, `parentsAlive`, `npcs`.
- Effect `"meet": { "rel": "friend|rival|mentor|pet", "cultivator": true, "realm": "same", "species": "dog", "bond": 40 }` creates someone new (they become `{name}` in that outcome's text). Effect `"npc": {...}` (see above) changes the person the event is about.
- A fight against that person: `"battle": { "enemy": { "npc": true }, ... }`.

## Activities (`data/activities.json`)

The **Do** tab. `config.perYear` limits how many a player can take per year, `groups` is the list of headings. Each activity has `id`, `group`, `label`, `desc`, optional `if`, `gold` or `item` (the cost, taken before the roll) and ordinary `outcomes`, so everything an event can do (battles, `meet`, `learnRandom`, items, flags) works here. Outcome text may use `{name}` after a `meet`. Keep rewards modest: qi from an activity should be well under a year of meditation.

## Paths (`data/paths.json`)

`config` (tier thresholds, picks per tier, tribulation odds), `ethos` (personality traits that events test with `ethos:name`) and `paths`. Each path has `kind` (`base`, `evolved` or `hybrid`), `grade`, `ethos`, `karma` (drift), `mods`, `trial` (the tribulation), and `skills` (`id`, `name`, `tier` 1-5, `type`/`sub` for fights, `mods`). Base paths have a `price` and may have a `talent`; they can `evolve` (`to`, `tier`, and the skill ids in `needs`). Evolved and hybrid paths set `tierStart: 4` and only list tier 4 and 5 skills. The effect `"learnPath": "id" | "random" | {grade:[a,b]}` gives a path.

## Talents (`data/talents.json`)

Each talent has `id`, `name`, `rarity` (common, rare, epic, legendary), `weight`, `desc` and `mods` (the same modifier keys as items). Methods in `data/paths.json` can carry `"talent": "id"` so only people with that talent can learn or buy them. In conditions use `talent:id`.

## Quests (`data/quests.json`)

The System offers these. Fields: `id`, `name`, `desc`, `if` (when it can be offered), `goal` (conditions that must all hold to finish), `delta` (counters that must rise by an amount since acceptance, e.g. `{"wins": 3}`), `years` (time allowed), `weight`, `reward` `{text, effects}` and optional `fail` `{text, effects}`. At most three are active.

## Tournament and contracts

The age-18 tournament lives in `data/events/tournament.json` (a chain of events using `next`). The effect `"offers": 1-5` (placement, 1 = champion) makes recruiters offer contracts. The terms per sect alignment and tier are in `js/tournament.js`. Sects added to `data/sects.json` are automatically included.

## Achievements (`data/achievements.json`)

```json
{ "id": "centenarian", "cat": "Long Life", "name": "Centenarian",
  "desc": "Live to 100.", "if": ["age>=100"], "reward": 10 }
```

- `if` uses the normal conditions, checked after every action. Extra names for achievements: `highest` (best realm this life), `lives` (lives lived), `totalKarma`, `paths` (paths and methods held), `masters` (at the top tier), `retired`, `alive` (1 or 0), and `cause:old age` (true once dead with a cause of death containing that text). To check a death, add `"alive==0"`.
- `reward` is karma paid once. `hidden: true` shows "???" until it is earned. `cat` groups achievements in the Feats tab.
- The simulator prints which achievements it never saw unlocked, to catch ones that are impossible or too hard.

## Karma tree (`data/karma.json`)

```json
{ "id": "e_blood", "branch": "evil", "tier": 1, "name": "Blood Tempering", "cost": 70,
  "desc": "While wicked: savage strength. Always: you leave yourself open.",
  "requires": ["e_vow"],
  "mods": { "power": 3, "regen": 1 },
  "always": { "guard": -0.1 } }
```

- `tier` is 0 for a vow/root, 1 for the first tier, 2 for the middle tier and 3 for the capstone. `tierTargets` records the measured effect-size goal for each tier.
- `branch` is `trunk` (always on), `good` (righteous at karma 60+), `evil` (wicked at 40 or less) or `neutral` (karma 41–59). The limits are `bands` at the top of the file. All three vows can be unlocked; the player selects one at birth and it is stored on that life.
- Branch `mods` work at full strength in-band and quarter strength outside it. `always` is the price while that vow is selected (negative numbers are fine). Trunk nodes use `always` and `start` only.
- `start` changes each new life: `gold`, `intelligence`, `health`, `lifespan`, `karma` (sets the starting karma stat) and `heavenly` (extra chance of the Heavenly root, 0.04 = 4%).
- `flow` scales karma-stat changes only; it never changes karma paid at death. Out-of-band flow effects are quarter strength. Do not add a karma-income multiplier to trials.
- `requires` lists nodes that must be owned first. Existing IDs are save data and must not be renamed. Vow nodes should not exclude each other.
- `trials` are repeatable one-life options available only after every node is owned. Each has `id`, `name`, `desc`, positive `cost`, and `mods`; the UI charges the cost when the player accepts at birth. The schema deliberately has no `flow` or payout field, so a trial cannot raise karma income.
- Keep tier costs arriving every 2–3 lives through about life 20 and target a median of 30–40 lives to complete all three branches. Use `node tools/simulate.js 300 --karma-tree` for completion timing. For a vow/node cohort use `node tools/simulate.js 300 --grant-node=e_overlord --vow=evil`; repeat short runs with different seeds to approach 1,000 lives per comparison. Compare realm 6+, average age, and early deaths against the node's burden.

## Cultivation manuals (`data/paths.json`, `data/skills.json`, `data/skillfx.json`)

Everything a character cultivates is a manual in `data/paths.json`. Kinds: `method` (a lesser manual, no tribulation, may be sold), `base` (a great manual with a tribulation, ethos, optional `evolve`), `evolved`, `hybrid`. `common` is made per character by sects (it counts toward the cap; the event `sect_manual_offer` lets the player accept or decline it with the effect `commonManual`).

```json
{ "id": "blazing_palm", "name": "Blazing Palm", "kind": "method", "grade": 1, "type": "attack", "sub": "fist",
  "element": "Fire", "desc": "Strikes wreathed in true flame.", "mods": { "power": 14 }, "price": 170, "minRealm": 1 }
```

- `config` holds the nine rank names, `tierYears` and `tierRealm` (what each rank asks), `tierMult` (strength per rank), `picks` (skills chosen per rank), `trialRanks` (great manuals face a tribulation at these ranks), `methodYearsMult` (lesser manuals practise more slowly) and `maxPaths` (the cap per life, currently 3).
- `mods` uses the equipment bonus keys (`power guard regen qiMult breakBonus luck intelligence meditation safety vitality`) and scales with rank. `element` makes a manual stronger for a matching root.
- `price` lists it in the Market (grades 1 to 3 only). Grades 5 and 6 need `chosen`: `{ "chance": 0.2, "if": ["luck>=45"] }`.
- `learnPath` teaches one from an event: an id, a list, `"random"`, or `{ "grade": [1, 2], "type": "attack", "method": true }`.

### Skills

`data/skills.json` maps a manual id to its skills: `{ "id": "sword_king_r3a", "name": "...", "tier": 3, "type": "attack", "sub": "blade", "fx": ["keen", "bleed"], "mods": { "power": 2.1 } }`. Every rank needs at least three. `type` decides the core action (attack, defense, vitality, support, cultivation), `sub` tunes it (blade crits, fist stuns, evasion dodges, barrier shields and so on), and `fx` lists riders from `data/skillfx.json` (including `summon`, `summon_hero`, `prohibit`, `illusion`, and `armory`). The numbers of each rider are in `js/battle.js` (the `R` table) and grow with rank and grade. `evolve.needs` lists skill ids that secretly evolve a great manual.

`node tools/gen-skills.js` regenerates the whole file; run it only if you want to throw away hand edits. To add a new effect: add it to `data/skillfx.json`, then to the `R` table in `js/battle.js`, then handle its status in `strike`, `afterHit`, `applySupport` or `tick`.

## Balance (`data/balance.json` and `data/realms.json`)

Health regeneration, old-age decline, event frequency, meditation and breakthrough risk are all numbers in `balance.json`. How much qi each realm needs and how many years it adds are in `realms.json`. Change them, then run `node tools/simulate.js` to see the effect. Pass `--set=path=value` to try a number first without editing a file.

## Shared history (`data/chronicle.json`)

`history` configures the world-wide timeline: `sectHomes` connects each faction to a known place, `relations` defines accord/rivalry transitions and their note templates, and `config` bounds yearly event chance, relation cooldown and retained ledger size. Runtime history is stored in `meta.history`, shared across lives; migrations seed it from the old life-local `p.world` and current age. Each ledger record carries a year, participants, site, source, certainty, cause and consequences. `js/chronicle.js` records world-state changes and faction transitions, plus player sect joins and promotions from rank 2 onward. Sect notes in the UI are rendered from these saved records, not generated from unrelated prose. Keep event text factual to its participants and recorded outcome; any future rumor or legend layer should be labeled as such. `node tools/simulate.js 200 --seed=5 --history` prints the retained event mix and faction relation counts.

## Story chains

A chain is just events linked by flags. Event 1 sets a flag, a later event requires it:

```json
{ "id": "stranger", "...": "...", "effects": { "setFlags": ["savedStranger"] } }
{ "id": "stranger2", "if": ["since:savedStranger>=6"], "weight": 20, "once": true, "...": "..." }
```

Give the follow-up a high `weight` and `once: true` so it shows up reasonably soon after it becomes available. The build tool warns you if you check a flag that nothing ever sets (usually a typo).

`node tools/build.js` also reports event conditions it can prove impossible, events with no random, mission, engine or reachable `next` entry point, and flags that are written but never read. These semantic findings are warnings so uncertain runtime conditions do not block a build. Player flags and NPC flags are separate: `npc.setFlags` does not satisfy a player `flag:` condition. Run `node tools/test-event-lint.js` after changing the lint rules. The analysis is conservative and does not model every random or player-dependent condition; a warning is a review prompt, not a direction to delete content.

## Writing tips

- Keep event text to 1-3 sentences. Players read hundreds of them.
- Give choices real trade-offs. Avoid "the obviously best option".
- Match tone: classic xianxia (sects, cave dwellings, tribulations, pills, rivals).
- Write your own text. Do not copy from novels, games, or other copyrighted works.
- Run `node tools/simulate.js` after adding several events to catch ones that never appear or kill too often.

## Code contributions

- The game runs with no build step and no dependencies, and that should stay true. Plain JavaScript, no frameworks.
- `engine.js` and `state.js` must not touch the DOM (so `tools/simulate.js` can run them).
- Open an issue before a big change so we can agree on the direction.

## Tournament cast
An event outcome with `"cast": true` makes the tournament cast: `rich`, `bully`, `genius` (rivals), `friend` and `crush` (friends). Use `{rich}`, `{bully.he}`, `{crush.his}` etc. in text, `"castBond": { "friend": 8 }` to change bonds, and `"battle": { "enemy": { "cast": "bully" } }` to fight one. `next` may be a list of ids; one is picked at random. See `data/events/tournament.json`. The bracket is drawn at random: `"tourney": "start"|"draw"|"win"|"lose"` moves the bracket along, scenes are events named `tf_<role>_a/_b` (a fight against a cast member), interludes are `ti_*`, and `"enemy": { "cast": "foe" }` fights whoever was drawn (use `{foe}` in text).

## Art and audio

Only submit assets you made yourself or that are CC0 / CC-BY, and credit the author in `CREDITS.md`.

The game currently ships no audio or image files: sounds and music are generated in `js/audio.js`, and the app icon (`icons/icon.svg`) is plain geometry. If you change the icon, re-render the PNGs from the SVG at 180, 192 and 512 px (plus a maskable 512 with 20% padding). Keep the sound code small and quiet by default.


## Dungeons, worlds and strategies

- `data/dungeons.json`: each dungeon has `floors` [min, max], `enemy` {kind, maxRealm}, a `boss` list of enemy ids, flavour `text` for fight/trap/treasure/shrine, `gold`, loot `items`, `clear` effects and an optional `status`. Set `"world": true` for a gate world. Start one from any outcome with the effect `"raid": "random" | "gate" | "<dungeon id>"`.
- `data/strategies.json`: `mods` (dmg, guard, crit, regen, heal, foeDmg, foeEn, flee, dodge), optional `when` (turnMax, turnMin, hpBelow, foeStronger, foeHpBelow) and `learn` requirements. Teach one with the effect `"learnStrategy": "random" | "<id>"`.
- Equipment sets: give an item `"set": "<id>"` and define the set in `balance.json` under `equipment.sets`.

## Static characters (`data/characters.json`)

Fixed, recurring characters across `sect`, `cult`, `imperial`, `hegemony`, `academy`, `world`, and `event` categories live in `data/characters.json` under `"characters": [...]`:
- Required: `"id"`, `"name"`.
- Optional: `"title"`, `"gender"`, `"category"`, `"faction"`, `"sectRank"` (`0..6`), `"age"`, `"lifespan"`, `"realm"` (`0..11`), `"substage"`, `"methods"` (manual IDs from `data/paths.json`), `"talents"`, `"status"`, `"stats"` (numeric DWS overrides), `"trait"`, `"rel"`, `"bond"`, `"public"` (`true` to appear in Notable World Figures before being met), `"immutable"` (`true` by default), `"bio"`.
- Events can introduce a static character with `"effects": { "meetStatic": "<character_id>" }`, and matching `"sect"` / `"cult"` entries automatically anchor into their faction's sect roster.

- Optional `"look"` object on static characters for pixel battle sprites: `{ hair, hairStyle, skin, robe, trim, weapon, helm, wings, horns, cloak, mask, motif, collar, aura }` (validated by `tools/build.js`).

## Battle replays (`js/battle.js`, `js/scene.js`, `js/sprites.js`)

- `js/battle.js` remains **strictly DOM-free** and records each finished fight deterministically onto `b.replay` **without calling any random function** (so simulation outputs stay bit-for-bit identical). Battle context (`src`, `id`, `floor`, `floorType`, `raid`, `world`, `sect`, `kind`, `enemyId`) is passed via transient `battleCtx` in `js/engine.js` and cleared after the fight so nothing extra is written to player state.
- Log entries store optional `{ report, replay, seen }`. Only the 5 most recent battle entries retain `replay` (`pruneReplays` in `js/state.js`), keeping `localStorage` compact; `normalize()` marks existing entries `seen = true` on load so old saves or reloaded games never auto-pop overlays.
- Replay impact cues are presentation-only: anticipation, hit-stop, and stage shake are derived from existing replay frames in `js/scene.js` and are not added to the serialized replay format or combat simulation. Keep the cues compatible with replay speed controls, `Skip`, and reduced-motion preferences.
- `replay` shape: `{ v: 1, ctx, me: { name, realm, align, gender, root, bg, restored, age, sect, equip: { w, a, h }, atkSub, atk, hp, max, en, enMax }, foe: { name, id, kind, realm, methods, boss, staticId, npcGender, npcAge, npcSect, npcRel, atk, atkDelta, hp, max, en, enMax }, beasts: [...], mns?: [...], loot?: string, res: "win"|"lose"|"flee"|"draw", ev: [...] }`.
- `ev` (capped at `80` frames while preserving `"end"`) uses compact keys: `{ k, t, w, mH, mM, mE, mA, mX, fH, fM, fE, fA, fX, mi?, s?, st?, fx?, n?, c?, b?, d?, mS? }` where `mi` indexes `replay.mns` (manual names stored once in the header), `st` is sprite pose (`atk | cast | guard | channel`), `k` is `atk | dodge | block | heal | shield | dot | status | summon | prohibit | illusion | revive | flee | end`, and `mX`/`fX` are `[id, num, isDebuff]` tuples for status icon strips.
- `js/sprites.js` and `js/scene.js` are UI-only (`document`/`<canvas>`): **never** load them in Node/VM tools (`tools/build.js`, `tools/simulate.js`, `tools/battle-sim.js`).

### Humanoid paper-doll sprites

- `composeHumanoid()` draws back layers (wings, cloak), body/clothing, chest emblems, collar, face/head, facial hair or horns, hair, masks, headgear, then held weapons. Parts share a 32×32 anchor space; offsets in part recipes are pixel offsets from that frame's top-left, and later layers cover earlier ones.
- Keep material colors on their own token ramps: cloth uses `R` (base), `r` (shadow), `S` (highlight), and `C` (accent); skin, hair, metal, and outline have separate tokens. Outfit palettes may swap the cloth ramp. Weapon and emblem overrides belong in that part's local palette tuple, never in the shared humanoid palette.
- The battle player's idle breath is presentation-only, yields to pose/anticipation animations, and must remain off under `prefers-reduced-motion`. Keep it scoped to the player actor so enemy and NPC looks stay unchanged.

## Lifestyles and style tags (`data/lifestyles.json`, `js/lifestyles.js`)

A **lifestyle** is an identity a character slowly forms over a life. Fifteen are defined in `data/lifestyles.json` (Delinquent, Demon, Saint, Two-Faced, Hermit, Merchant Prince, Knight-Errant, Loyal Disciple, Battle Maniac, Scholar-Artisan, Beast-Kin, Carefree Drifter, Sovereign, Heaven-Defier, Avenger). It is separate from the karma vow (Righteous / Wicked / Balance): the vow is a chosen karma-tree path, the lifestyle is emergent and per life.

**Style tags.** Choices, manuals (`data/paths.json`), sects, activities and items can carry an optional `style` list of up to 3 tags. The 20 valid tags are listed in `data/lifestyles.json` (`tags`): mercy, cruelty, honor, betrayal, deceit, defiance, obedience, ambition, greed, generosity, solitude, fellowship, violence, restraint, scholarship, nature, indulgence, risk, vengeance, sacrifice.

```json
{ "label": "Take the bandit's coin and look away", "style": ["greed", "deceit"], "outcomes": [ ... ] }
```

- **Tag every choice that says something about character**: a karma change, a kill, theft, betrayal or sparing someone, a show of loyalty or defiance. Leave neutral choices untagged. `node tools/build.js` prints a warning (not an error) listing karma/kill/steal/betray/spare choices that have no tag, and the tag coverage.
- Use the tag that describes the **act**, not the result. Pick the 1-3 that matter most.
- `node tools/tag-lifestyles.js` proposes tags for existing content. It is a dry run unless you add `--write`, and `--force` ignores tags that already exist, so only use it for a dry run (with `--write` it would overwrite hand-edited tags). Always review its "least certain" list.

**How it works.** Each tagged choice adds *lean* to the lifestyles whose `affinity` map (tag to -2..+2) matches it. Lean decays a little every year (`balance.lifestyle.decay`). A lifestyle is *formed* when its lean passes `thresholds` and leads the runner-up by `leadMargin`: tier 0 Unformed, 1 Leaning, 2 Committed, 3 Devoted. For a choice, *fit* is the sum of tag x affinity for the main lifestyle:

- **Aligned (fit > 0):** better odds and gains (`alignedChance`, `alignedGain`).
- **Against the grain (fit < 0):** odds multiplied down (never below a floor, so every option stays playable). A failed roll costs a bit of health. A choice with no roll can give a temporary *Heart Knot* status instead.
- **Defiance:** winning a *rolled* against-the-grain choice, or a fight forced by one, pays a larger reward (`defianceMult` per lifestyle, scaled by tier) and shifts lean toward the tags you used. Choices with no roll never give a defiance reward.
- **Perks** per tier use existing modifiers (`power`, `steel`, `luck`, ...), battle riders from `data/skillfx.json`, and a few `special` hooks (shop prices, seclusion, sect merit, tamed beasts, breakthrough failure, ...). New lifestyles only need new JSON.
- **Crisis of Path:** when two leans are close, or a Devoted character keeps defying their lifestyle, the `crisis_of_path` event offers to reaffirm, shift or clear.

**In events.** Conditions: `lifestyle:saint` (the main lifestyle, at tier 1 or higher) and `lifestyleTier>=2`. Effect: `"lifestyle": "reaffirm" | "shift" | "clear"`. `data/events/lifestyle.json` holds an adoption, ascension and trial event for every lifestyle; copy their shape for new ones.

**Balance and tools.** `balance.lifestyle.enabled` switches the mechanics off. `node tools/simulate.js 500 --lifestyle=saint --tier=3` holds every life at one lifestyle from age 16, and `node tools/battle-sim.js --lifestyle=saint --tier=3` compares fights. Saves keep `p.lifestyle`; `normalize()` back-fills it for older saves from manuals, sect, karma and flags (see `G.lifestyles.migrate`).
