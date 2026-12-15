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
| `weight` | How common it is. Higher is more common (typical: 2 rare, 5 common). |
| `once` | `true` means it can happen only once per life. |
| `if` | List of conditions that must all be true (see below). |
| `choices` | The buttons the player can press. |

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
{ "id": "e_blood", "branch": "evil", "name": "Blood Tempering", "cost": 90,
  "desc": "While wicked: savage strength. Always: you leave yourself open.",
  "requires": ["e_vow"],
  "mods": { "power": 3, "regen": 1 },
  "always": { "guard": -0.1 } }
```

- `branch` is `trunk` (always on), `good` (works while the life's karma stat is 60 or more), `evil` (40 or less) or `neutral` (in between). The limits are `bands` at the top of the file.
- `mods` only work while the branch's band is active. `always` works all the time: use it for the price of the path (negative numbers are fine). Trunk nodes use `always` and `start` only.
- `start` changes each new life: `gold`, `intelligence`, `health`, `lifespan`, `karma` (sets the starting karma stat) and `heavenly` (extra chance of the Heavenly root, 0.04 = 4%).
- `flow` multiplies karma changes: `{ "gain": 0.5 }` halves good karma gained, `{ "loss": 1.5 }` makes losses 1.5 times bigger.
- `requires` lists nodes that must be owned first. `excludes` lists nodes that cannot be owned together (that is how each save commits to one vow).
- Keep the paths balanced: run `node tools/simulate.js 3000 --path=good`, `--path=evil` and `--path=neutral` and compare the "Reached realm 6+" lines. They should be close, with each path stronger in a different way and each paying a different price.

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

## Story chains

A chain is just events linked by flags. Event 1 sets a flag, a later event requires it:

```json
{ "id": "stranger", "...": "...", "effects": { "setFlags": ["savedStranger"] } }
{ "id": "stranger2", "if": ["since:savedStranger>=6"], "weight": 20, "once": true, "...": "..." }
```

Give the follow-up a high `weight` and `once: true` so it shows up reasonably soon after it becomes available. The build tool warns you if you check a flag that nothing ever sets (usually a typo).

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
- `replay` shape: `{ v: 1, ctx, me: { name, realm, align, gender, root, bg, restored, age, sect, equip: { w, a, h }, atkSub, atk, hp, max, en, enMax }, foe: { name, id, kind, realm, methods, boss, staticId, npcGender, npcAge, npcSect, npcRel, atk, atkDelta, hp, max, en, enMax }, beasts: [...], mns?: [...], loot?: string, res: "win"|"lose"|"flee"|"draw", ev: [...] }`.
- `ev` (capped at `80` frames while preserving `"end"`) uses compact keys: `{ k, t, w, mH, mM, mE, mA, mX, fH, fM, fE, fA, fX, mi?, s?, st?, fx?, n?, c?, b?, d?, mS? }` where `mi` indexes `replay.mns` (manual names stored once in the header), `st` is sprite pose (`atk | cast | guard | channel`), `k` is `atk | dodge | block | heal | shield | dot | status | summon | prohibit | illusion | revive | flee | end`, and `mX`/`fX` are `[id, num, isDebuff]` tuples for status icon strips.
- `js/sprites.js` and `js/scene.js` are UI-only (`document`/`<canvas>`): **never** load them in Node/VM tools (`tools/build.js`, `tools/simulate.js`, `tools/battle-sim.js`).
