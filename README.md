# Cultivation Life

An open-source, text-based **cultivation (xianxia) life simulator** that runs in your browser. Inspired by the "tap to age up" style of life sims: you live one year at a time, face events, make choices, break through realms, and reincarnate when you die.

No build step is needed to play. **Open `index.html` in any browser.** Your progress saves automatically.

## How to play

- **Age Up** moves one year forward and may trigger an event with choices.
- **Meditate** (once per year) gains extra qi, with a small risk of qi deviation.
- **Seclude 10 yrs** skips ahead in quiet cultivation. It stops early if an event happens, a breakthrough is ready, or your health is low.
- When your qi bar fills, **Attempt Breakthrough** to reach the next realm. Pills improve the odds, but no breakthrough is ever above 90%, and the cap drops with each realm. Failure hurts more the higher you climb.
- When you die, you earn **karma** that makes your next life a little better. There is no ending to win: you live, cultivate and grow until you die of old age, an accident or a bad choice. Your realm (Mortal up to Body Restoration, 12 in all, each split into Early, Middle, Late and Peak) is how far your life got. If you have children, you can also **retire** at any time after age 30 and pass the legacy on, handing your best equipment down as an heirloom.
- **🎒 Bag** holds your pills and equipment. Use pills, and equip a weapon, armor and talisman for bonuses. The **Market** tab sells common items for gold, and rarer ones turn up in events.
- **Manuals are rare.** Most mortals are born without one, and without a manual your qi does not stir at all. You may be born into a clan that has one, or find one by luck (but those who covet manuals will kill for them), or a passing cultivator or sect recruiter may take an interest in you.
- **📜 Cultivation manuals** are the one system for everything you cultivate. You can follow at most **three in a lifetime** (a sect's gift counts too), and manuals cannot be removed once accepted—so **every origin** (birth, inheritance, events, dungeons, quests, sects, and the Market) lets you inspect a manual and **accept or refuse** it beforehand to keep a slot free. When you join a sect the elders lay out three or four manuals, some written for you and some from the sect's library: take one, or take none and wait for something better. At the start of a life you may pick one of four offered manuals, or none at all to keep your options open. Every manual has **nine ranks** (Initiate, Novice, Adept, Proficient, Master, Venerable, Grandmaster, Sage, Transcendent) that arrive with years of practice and your realm, and **every rank lets you choose a skill** from three on offer. Lesser manuals (Yellow to Primordial grade) are sold at the market or found in the world; great manuals (Soul Devouring Canon, Heavenly Sword Canon and more) also face a tribulation at ranks 3, 5, 7 and 9, shape your personality, and can evolve in secret or merge into hybrids.
- **🖥 System & Rumors:** a Highfield tactical HUD (switchable to Manhua System or Fate VN themes via **🎨 UI**) with continuous stats, quests, titles, and a **yearly world/social/academy rumor strip** right on the home panel.
- **🏫 School & Academy (ages 6–17):** BitLife-inspired academy life with **14 randomly generated students** (no pre-forced crush—romance is purely by player choice; titles, age, cultivation rank, grades, looks, power, clubs, flirt/sweetheart/bully/invite-club actions), a full **Faculty** (Principal, Vice Principal, Academy Clerk, and 3 subject Teachers with role-specific interactions), **Clubs** (including founding custom Higurashi-inspired clubs with slice-of-life events), **World-Lore Lessons**, and Age-16 Future Tracks (Sect Prep, Merchant Union, Imperial Exam). Plus expanded yearly events for parents, part-time work, relationships, trips, and rare bandits.
- **🔍 Character Dossier & Static Figures:** Click **Details** on any classmate, faculty member, sect member, family member, or NPC to view their full character sheet (age, gender, cultivation rank, titles, manuals, talents, status tags, and full numeric attribute matrix). Includes **33+ integrated characters from Delusional Wall Street** (with their classes adapted as cultivation manuals and skills) plus **Founding Patriarchs, Supreme Elders, Cult Sovereigns, and Imperial Throne figures** across all seven sects, cults, and imperial courts, browsable under **👪 People** with category filters.
- **✨ Talents:** some people are born suited to a path: blood cultivation, beast taming, sword bones, alchemy, formations, poison, thunder, soul and more (common to legendary). Talents give passive bonuses, unlock special arts and special Do activities, and may pass to your heirs.
- **🏟 The age-18 tournament:** the year you turn 18 (if you have no sect) every sect holds an open tournament. Three automatic rounds decide your placement, and recruiters who like you offer **contracts**. Most are harsh (yearly dues, a cut stipend, being bound for years, and for demonic sects a blood oath that drains your health), because the only thing you really get is a way to cultivate. Place well, or have remarkable talent or a heavenly root, and the terms improve, up to a free **elite** contract. Breaking a contract early costs health and brings hunters.
- **🗡 Skills with real effects:** about 2,844 skills across 120 manuals, each with its own mix of 34 battle effects: bleeding, burning, poison that worsens each turn, lifesteal, armour-breaking, marks, seals, counter-strikes, reflection, haste, charged blows, executions, spirit/hero summons, manual prohibitions, layered illusions, spatial armories and more. See `data/skillfx.json`.
- **☠ Pill toxin:** every pill adds toxin, which fades slowly. Take too many and your hands shake, then you can die of an overdose. Antidotes, purging pills and antitoxin lotus clear it.
- **⚖ Sect duty:** higher ranks get more missions and more compulsory ones. Neglect them and the sect takes merit and blood, sends a watchdog, humiliates you in public, demotes you, and finally expels you.
- **💍 Propose** to a friend or sect member once your bond is high enough. The higher the bond, the better your odds.
- **🧭 Do** is a menu of things to spend spare time on (three a year): practise in the woods, hunt, tame a wild beast, explore ruins, work odd jobs, gamble, visit shops (herbalist, blacksmith, black market, animal market, manual stall), and darker deeds such as stealing, robbing travellers, killing a stranger or seeking a fling. Everything has consequences for karma, health and the people around you.
- **🏯 Sects**: join one of seven sects (righteous Azure Cloud and Heavenly Sword Pavilion, demonic Blood Moon and Shadow Lotus Cult, the alchemist Verdant Pill Pavilion, the merchant Golden Ledger Guild, and Hundred Beasts Valley) through recruiters who judge you (talent, learning, methods, karma and alignment all count). Each has seven ranks, and a **roster of members** you can befriend, win as backers, learn from or offend (offend a senior and you may face a mock battle to the death). Each year the **mission board** offers up to three missions (low, some or high risk, some long and interactive; one is compulsory) to earn **merit**, then pass a promotion trial to rise. Every rank pays a yearly gold stipend, gives bonuses, and rewards you with items, qi or lifespan. Joining a different sect starts you over at the bottom.
- **👪 People**: you are born with parents and maybe siblings, and meet friends, rivals, mentors and pets along the way. Each year you can spend time with a few of them (talk, gifts, advice, ask to be taught a manual, spar, make peace, duel to the death, hire an assassin, feed a pet...). They have their own events: illness, betrayal, weddings, deaths, ambushes. Family: you may meet a partner (a mortal, or a fellow cultivator as a dao companion), strengthen your bond, and have up to three children. A strong bond gives a small luck bonus. Mortal partners grow old and pass away. Train your children with events. When you die, you can **continue as one of your children**: they keep their root, get a boost to intelligence and luck from their talent, and inherit some gold and your best method. Or reincarnate as a new soul.
- **☯ Karma tree:** karma is paid at final death or retirement; regression and soul-egg rebirth continue the same life without a payout. Buy permanent upgrades across three vow branches, then choose one owned vow at each birth. Its benefits are full in-band and quarter strength out-of-band; its stated burdens remain for the life. The tree has a clear end, after which you can accept repeatable one-life trials: their cost is paid when you begin, and trials never increase karma income. Lifetime karma adds up to +20 lifespan at 1,200 and +20 luck at 1,000, for ordinary starts and heirs alike. Good and evil alignment at equal distance from neutral earns comparable karma.
- **🧭 Lifestyle:** your choices, manuals, sect, activities and even some items slowly shape an identity (15 lifestyles, from Saint and Demon to Delinquent, Two-Faced, Hermit, Knight-Errant, Heaven-Defier and more). It forms gradually (Unformed, Leaning, Committed, Devoted). Choices that fit your lifestyle succeed more often and pay a little more; choices against it are harder and cost you peace of mind, but if you succeed anyway you earn a bigger reward and may start to change course. Each lifestyle has perks, battle effects, recruiter leanings and its own events. See the **Lifestyle** card on the System screen.
- **⚔ Battles & Animated Replays:** Your cultivation manuals become active combat skills (`attack`, `defense`, `vitality`, `support`, `cultivation`). Fights resolve automatically and also record a lightweight **animated pixel-art replay** (`js/scene.js`, `js/sprites.js`) showing attacks, anticipation on critical and finishing blows, brief visual hit-stop, restrained impact shake, crits, shields, debuffs, summons, backdrops, danger ratings (`Trivial`–`Deadly`), speed (`x1`/`x2`/`x4`), and `Skip`, while keeping the collapsible **Battle report** and `🎬 Replay` button in the log. These presentation cues never change combat results and are suppressed by reduced-motion preferences. Toggle auto-playback anytime with **🎬 Anim**. Some fights are to the death, and wounds carry over.
- **More to happen:** most years bring an event, and some bring a second one right after it.
- **🏆 Feats (achievements):** 63 permanent milestones across cultivation, long life, wealth, sects, family, methods and many lives. Each unlocks once and pays a little karma. Some are hidden until you earn them.
- **? Help** reopens the how-to-play guide (it opens by itself the first time). **🔊 Sound**, **🎵 Music** and **Aa Text size** are in the footer; sound effects and the soft generated music are made in your browser, no audio files. Your name glows brighter as your realm rises. Music mood follows your karma.
- **Install / offline:** served from GitHub Pages (https), the game can be installed as an app from your browser menu (or the Install button) and keeps working offline.
- **Export Save / Import Save** let you back up your game or move it between devices.

## Project layout

```
index.html          the page
css/style.css       look and feel
manifest.webmanifest  install-as-app info
sw.js             service worker (offline support)
icons/            app icons (icon.svg is the source; PNGs are renders of it)
js/
  util.js           small helpers (random, clamp)
  settings.js       sound, music, text size and tutorial settings
  audio.js          generated sound effects and music (WebAudio, no files)
  items.js          inventory and equipment helpers
  chronicle.js      the yearly world, market, sect and relations notes
  sects.js          sect ranks, merit, stipends, recruiter auditions and the mission board
  family.js         partner, children and heirs
  characters.js     static recurring characters foundation (data/characters.json)
  activities.js     the Do menu (data/activities.json)
  talents.js        inborn talents (data/talents.json)
  quests.js         the System's quests (data/quests.json)
  tournament.js     the age-18 tournament and sect contracts
  school.js         academy roster, faculty, clubs, lore quizzes and age-16 tracks
  people.js         parents, siblings, friends, rivals, mentors, pets and social actions
  karma.js          the karma upgrade tree
  achievements.js   unlocking achievements
  conditions.js     the "if" mini-language used by the data files
  lifestyles.js     the lifestyle system: style tags, lean, tiers, fit, defiance (data/lifestyles.json)
  state.js          player state, log, save/load
  engine.js         game rules (no DOM, so it can be tested in Node)
  battle.js         turn-based battles & deterministic replay recorder (DOM-free)
  help.js           the how-to-play guide
  sprites.js        original 16-bit xianxia pixel sprites, backdrops, and icons (UI-only)
  scene.js          animated parchment battle-replay overlay player (UI-only)
  ui.js             drawing the screen, buttons
  main.js           starts the game
data/
  realms.json       cultivation realms (qi needed, lifespan gained)
  roots.json        spiritual roots
  items.json        pills and equipment
  paths.json        the cultivation manuals
  skills.json       the skills each rank of each manual offers (made by tools/gen-skills.js)
  skillfx.json      the list of skill effects
  sects.json        sects, their ranks, stipends and bonuses
  missions.json     the missions on the sect mission board
  karma.json        the karma upgrade tree (three paths and a trunk)
  achievements.json the achievements
  lifestyles.json   the style tags and the 15 lifestyles (affinities, perks, penalties, chronicle lines)
  balance.json      tuning numbers: health regen, old-age decline, risks, equipment sets and refining
  flavor.json       names and "quiet year" text
  events/*.json     all life events (this is where most contributions go)
  bundle.js         GENERATED from the above by tools/build.js
tools/
  build.js          validates data/ and generates data/bundle.js
  simulate.js       plays many lives with a bot and prints balance statistics
  tag-lifestyles.js proposes `style` tags for event choices, manuals, sects, activities and items
```

## Adding content (no coding needed)

Events are plain JSON in `data/events/`. See **[CONTRIBUTING.md](CONTRIBUTING.md)** for the format and examples. After editing, run:

```
node tools/build.js
```

This checks your data for mistakes (typos in flag names, missing fields, and so on) and regenerates `data/bundle.js`. Then refresh `index.html`.

The validator also lints event reachability and simple condition contradictions. Definite unreachable event/choice conditions and unused flag writes are reported as warnings; malformed data and flag reads with no known writer remain build errors. Run `node tools/test-event-lint.js` to check the semantic-lint fixtures.

### Editing directly on GitHub (nothing to install)

You can also edit any file in `data/` on github.com: open it, click the pencil icon, change it, and commit. A workflow called **Build data bundle** then validates your JSON and rebuilds `data/bundle.js` for you, so the live game updates about a minute later.

- Watch the **Actions** tab. A green check means it worked.
- A red X means the data has a mistake. Click the run to read the error (it names the file, the event and the line). The game keeps using the last good version until you fix it.
- Pull requests get the same validation as a check, so mistakes are caught before merging.
- The workflow lives in `.github/workflows/build.yml`.

## Testing balance

Run the deterministic golden-master check with `node tools/check-determinism.js` (or `npm run test:determinism`). It compares the complete output of a 200-life simulation with seed 5 against a checked-in reference and fails if any byte changes. When a simulation change is intentional, review the new output and update the reference with `node tools/check-determinism.js --record`. Karma regression checks run with `node tools/test-karma.js`.

```
node tools/simulate.js 300
```

Plays the requested number of lives with a bot (random event choices, but it equips gear, heals when hurt, and shops) and prints average lifespan, realms reached, causes of death, what killed characters, and which events are too rare or too common. Use it after changing events or numbers.

You can try numbers **without editing any file**, and compare runs by fixing the random seed:

```
node tools/simulate.js 300 --seed=5 --set=balance.regen.max=2 --set=realms.3.need=3000
node tools/simulate.js 300 --meditate=0.3     # a player who meditates only 30% of years
node tools/simulate.js 300 --no-items         # ignore the inventory system
node tools/simulate.js 300 --no-techniques    # the bot stops buying manuals
node tools/simulate.js 300 --path=evil        # everyone owns the Wicked path and chooses its vow
node tools/simulate.js 300 --heirs             # each life continues as the most talented child
node tools/simulate.js 500 --lifestyle=saint --tier=3   # hold every life at one lifestyle from age 16
node tools/simulate.js 300 --missions=0       # sect members never take missions (default 0.5 of years)
node tools/simulate.js 300 --grant=void_meditation   # everyone starts with this manual
node tools/simulate.js 300 --karma-tree       # auto-buy nodes and estimate tree completion
node tools/simulate.js 300 --grant-node=e_overlord --vow=evil  # test a path through a capstone
node tools/simulate.js 500 --karma-band=good --vow=good --grant-node=g_saint --manual  # hold in-band for vow balance checks
```

`--grant` is handy for checking one path or method on its own.

Current target (bot that meditates every year): about 12% of lives reach Void Refinement (realm 6) or beyond, deeper realms get rarer, most lives end of old age, and under 10% die young or from danger. A player who meditates less usually peaks around Nascent Soul.

Requires [Node.js](https://nodejs.org) 16 or newer for the tools. The game itself needs only a browser.

## v0.19 highlights

- Status effects (`data/status.json`, `js/status.js`) with cures by item, path or sect service.
- Sect perks: affairs, land, disciples, personal common manual; contract renegotiation on promotion/expiry.
- Recruiters score you by cultivation, wealth, talent, placing, stats and fighting record (`scout` in `js/tournament.js`).
- Genetics: children mix parents' stats, roots and talents; partners have rich profiles.

## v0.20 highlights

- Dungeon raids and gates to other worlds (`data/dungeons.json`, `js/raids.js`): floor-by-floor runs with push-on/retreat choices.
- Battle strategies (`data/strategies.json`, `js/strategies.js`): 20 Chinese and European strategies, learned over time and equipped in slots; skills can be toggled off.
- Equipment: helm and boots slots, refinement, set bonuses, comparison, sell and Equip best (`balance.json` > `equipment`).

## v0.29.0 highlights

- **Soul arts: four new great manuals** (`js/soularts.js`, settings in `balance.soulArts`, `enabled: 0` switches the mechanics off). Borrowed Skin Scripture (take over a defeated human's body and life), Millennium Life Scripture (soul-eggs and rebirth), Symbiotic Parasite Canon (ride inside another person, drain them, rebuild your own body) and Clock-Turning Regression Canon (rewind on death, keeping stats, gold and manuals). Each has 27 skills and a rare find event in `data/events/path-finds.json`. They are marked `"special": true` so random offers never hand them out.
- New prompts `__snatch__` and `__hosted__`; a Soul arts section in the Manuals tab; `tools/simulate.js` bot plays them (`--grant=regressor` and so on) and prints a "Soul arts:" line.

## v0.30.9
- Seeded simulations are now identical across platforms and Node versions: `Math.pow` and `Math.log10` (which differ in the last bit between Node/V8 builds) are replaced by exact `Game.util.pow` / `Game.util.log10`.

## v0.30.8
- Fixed: event cooldowns no longer stay blocked after a Regressor rewind, body snatch or host age change (a cooldown recorded at a later age than the current one is now ignored).

## v0.30.7

- Fixed: a new game showed no character creator and "Reincarnate" did nothing (`defaultVow is not defined` in `openCreator`, js/ui.js).

## v0.30.5 highlights

- **Shared world history:** a bounded history ledger and world clock persist across heirs and new lives. Sect accords, rivalries, joins and senior promotions are recorded with their participants, location, cause and consequences, then shown as sect annals; world-state changes feed the yearly chronicle. Older saves seed the shared world from their existing chronicle conditions. `node tools/simulate.js 200 --seed=5 --history` reports recorded history and sect relations.

## v0.30.4 highlights

- **Event pacing:** event chance remains a yearly opportunity gate and event `weight` remains relative to other eligible events. Events can now set cooldowns and hardship severity; recent hardship decays over time and temporarily reduces the odds of another hardship-tagged event. Outcome losses also contribute, and forced story beats remain available.
- **Storylet selection:** eligible events are organized into named pools. Pool weights keep large event collections from dominating by volume; bounded salience favors relevant, specific scenes, while event weights still tune choices within a salience rank. Forced and queued story beats retain priority. Use `node tools/simulate.js 200 --seed=5 --storylets` to inspect pool representation and event coverage.
- **Paper-doll battle sprites:** humanoid layers use a documented back-to-front draw order, shared cloth ramp tokens, and part-local weapon/emblem palette overrides. The player's sprite has a restrained 2.8-second idle breath that yields to replay poses and is disabled by reduced-motion settings.

- Karma vows are permanent unlocks selected at each birth and stored on that life; branch effects run at full strength in-band and quarter strength out-of-band. Existing node IDs and save spending are preserved.
- Tier prices are retuned to keep purchases coming through the middle game; all three vow branches can be unlocked. At full tree completion, optional paid one-life trials offer a benefit and a measurable burden without modifying karma payout.
- Karma passive caps are delayed (+20 lifespan by 1,200 lifetime karma; +20 luck by 1,000 for both ordinary births and heirs). Final-death alignment rewards treat equally distant good and evil alignment equally.
- `node tools/test-karma.js` checks alignment-payout symmetry and spent-karma migration. `node tools/simulate.js 300 --karma-tree` estimates the median lives to complete the tree.

## v0.28.0 highlights

- **Lifestyle system (`js/lifestyles.js`, `data/lifestyles.json`, `data/events/lifestyle.json`):** 20 style tags on event choices, manuals, sects, activities and items feed a hidden "lean" for each of 15 lifestyles. Lean decays slowly each year, so a life can change course. Tiers: Unformed, Leaning, Committed, Devoted. Aligned choices get better odds and gains; against-the-grain choices get worse odds (never removed) and may cost health or a temporary Heart Knot, but a won gamble pays a larger **defiance** reward and shifts your lean. Perks use existing modifiers and battle riders, so a lifestyle can change fights, shop prices, seclusion, sect merit and more.
- **Reactions:** sect recruiters and auditions, tournament scouts, NPCs, the yearly chronicle and 46 new events (adoption, ascension, trial for each lifestyle, plus a shared Crisis of Path) react to who you are becoming.
- **Content pass:** about 930 of 1,200 existing choices now carry style tags, and 56 events gained extra choices (betray, avenge, defy, obey). New content should be tagged too: see CONTRIBUTING.md.
- **Tools:** `tools/tag-lifestyles.js` (dry run by default, `--write` to apply), a style-tag lint in `tools/build.js`, and `--lifestyle=<id> [--tier=n]` in `tools/simulate.js` and `tools/battle-sim.js`. Set `balance.lifestyle.enabled` to `0` to switch the lifestyle mechanics off (the new events then play as ordinary events).
- **Fix:** declining a beast-tame offer during a dungeon raid no longer throws an error.

## v0.27.0 highlights

- **Situation-Aware Battle Scenes & Visual Polish (`js/sprites.js`, `js/scene.js`):**
  - **Custom Fighters & Enemies:** Per-ID pixel-art recipes for all **34 enemies**; player sprites reflect gender, spiritual root, background, sect emblem, elder age cues, Body Restoration aura, and visible equipped weapon, armor, helm, or attack-manual style; **45 named/static NPCs** carry curated character-sheet looks (`data/characters.json` `look`). Sprites also display capped translucent status overlays (`封` seal, shield dome, ice shell, burn flames, poison bubbles, bleed drips, stun stars, illusion clone, spirit aura).
  - **27 Context Backdrops & Atmosphere:** Priority-ordered `sceneFor(ctx)` covers every battle location—dungeons (`wolf_den`, `bandit_fort`, `miasma_swamp`, `sunken_vault`, `blood_cathedral`, `dragon_tomb`), gate worlds (`frozen_world`, `ghost_hell`, `beast_primeval`, `clockwork_heaven`), `tribulation`, `mindscape`, `mirage_theater`, `r18_chamber`, `tournament`, `academy`, `sect_war`, `sect_hall`, `sect_yard`, `ruins`, `graveyard`, `town_alley`, `town_day`, `forest_road`, `snow_peak`, `bamboo_woods`, and `mountain`—with parallax silhouettes, time-of-day palettes, weather particles (disabled under `prefers-reduced-motion`), entrance animations, and Boss Intro Cards.
  - **34 Distinct Rider VFX, Poses & Phase Beats:** Distinct visual effects for every rider in `R`, **`Manual · Skill`** banners, sprite `atk`/`cast`/`guard`/`channel` poses, phase beats (crit zoom, shield-break shatter, rebirth flare, summon pop-in, <25% HP stagger, slow-motion final blow), and a rich **Outcome End Card** (`VICTORY`, `DEFEAT`, `ESCAPED`, `DRAW`) displaying spoils, effect highlights, and one-tap close.

## v0.26.0 highlights

- **Animated Pixel-Art Battle Replays (`js/scene.js`, `js/sprites.js`):** Battles now play back in a warm parchment frame with an `atk * hp` danger indicator (`Trivial`–`Deadly`), smooth dual HP bars, 7 xianxia pixel backdrops (`mountain`, `bamboo`, `swamp`, `cave`, `courtyard`, `town`, `tribulation`), element-tinted enemy kinds (`beast`, `spirit`, `human`, `construct`, `boss`), summoned spirit/hero figures, slash arcs, non-overlapping color-coded floating combat numbers, pixel status icons for all 34 combat riders, speed toggle (`x1`/`x2`/`x4`), `Skip`, `🎬 Replay` buttons in the story log, and an **🎬 Anim** footer setting.
- **Impact cues:** Critical and finishing attacks get a short anticipation pose before contact; impacts add a brief visual hit-stop. Only critical and finishing blows shake the framed stage: at most three critical shakes plus one finisher shake per replay, capped at 3px displacement. Cue timing follows replay speed and respects reduced-motion preferences.
- **Academy / School System (ages 6–17, `js/school.js`, `data/school.json`, `data/events/school.json`):** BitLife-style classmates, teacher, grades, popularity, Study/Slack/Spar/Groom/Bully actions, Higurashi-inspired joinable or custom-founded School Clubs, interactive World-Lore lessons & exams, Age-16 specialization tracks (**Sect Recruiting Prep**, **Merchant Union Prep**, **Imperial Examination Prep**), school festivals, inter-academy tournaments, school bullies/being a bully, and romance/drama events.
- **UI Themes & Codex Menu:** Live **`🎨 UI`** theme selector defaulting to **Highfield** (and switching between **Highfield**, **Manhua Cultivation**, and **Fate/stay night VN**), plus a dedicated **`📖 Codex`** menu explaining the continuous DWS stat system, manuals, 12 realms, and 34 combat riders.
- **Delusional Wall Street continuous stat system + Looks (`js/stats.js`):** replaces the old 1–100 stat cap with a continuous numeric scale (`0–949` mortal / `950–1000` cosmic at Tribulation Transcendence+ and Body Restoration) and Normalized Power Tiers (`T0 Baseline` through `T6 Cosmic`), Banded **Hearts (HP)** (`Band 0: 0–1,000` through `Band 4: 50,001+`), **Constitution** (`T:B:M` with Body and Mind endurance up to `1000` each, `T = B + M`), **Cultivation Manual Power Slots** (`First`, `Second`, `Third`, plus `Extra Manuals` for exceptions such as Power of Gluttony), **Proficiency**, **Looks**, **Social**, **Charisma**, **Ruthlessness** (`0–1000` scale + Detachment `D`), **Wealth**, **Influence**, **River**, and **Steel**. Old saves migrate seamlessly in `normalize()`.
- 13 new cultivation manuals including **Power of Gluttony** (devours slain foes' stats and manuals past the 3-manual cap), **Prohibition Land** (silences manual powers and strips extra manuals/stats at rank 9), **Beast Tamer** (contracts willing/overwhelmed dungeon monsters as overworld soldiers), **Reality Master** (layered virtual fantasy worlds, including a playable false-victory illusion anomaly if an enemy traps you), **Imperial Hegemony Manual** (90% enemy suppression, +20% stats, past-hero summons, and spatial armory storage), **Gravity Tiger Manual**, **Cloud Sky Manual**, **Frostbone King**, **Phantom Space Spirit King Manual**, **Summoner Manual**, **Lightning Assassin**, **Corpse Refiner**, and **Feast & Elixir Buffer Manual**.
- 5 new battle riders (`summon`, `summon_hero`, `prohibit`, `illusion`, `armory`) in `data/skillfx.json` and `js/battle.js`.
- **Accept or refuse every manual:** birth manuals, heir legacies, events, raids, quests, and Market purchases all ask before filling one of your permanent 3 manual slots.
- **Expanded mature romance (R16–18), dual cultivation, and infidelity:** new intimate dual cultivation, secret trysts, pleasure-pavilion visits, temptation, and cheating-discovery events with real partner and karma consequences.
- **Body Restoration realm (realm 12):** ascending past True Immortal into **Body Restoration** sheds centuries of age to return to youth while permanently boosting health, stats, power, guard, vitality, and combat strength.

## v0.22 highlights

- Methods are now **cultivation manuals**. The cap is three per life, and every manual (lesser or great) has nine ranks.
- **A skill choice at every rank** of every manual, with 2,493 generated skills and 29 distinct battle effects (`data/skills.json`, `data/skillfx.json`, `tools/gen-skills.js`).
- The tournament has a random number of rounds (3 to 5), a shuffled draw of the cast, and a pool of interludes.
- Old saves migrate: ranks are recalculated and any missing skill choices appear in the Manuals tab.

## v0.21 highlights

- **Methods replace arts.** `data/techniques.json` and `js/techniques.js` are gone: every method is a `kind:"method"` entry in `data/paths.json`. Event effects `learn`/`learnRandom`/`forget` became `learnPath`/`forgetPath`; old saves migrate automatically.
- Character creator at the start of a life (name, gender, family, root, stats, a starting talent).
- Names in the story text are clickable and open that person in the People tab.
- A short yearly note on the world, market, sects and your relations (`data/chronicle.json`, `js/chronicle.js`).
- A four-round tournament with a cast (the rich kid, the bully, a friend, a crush, the prodigy) who stay in your life afterwards.

## Roadmap

- [x] Playable core loop, 29 events, 3 story chains, realms, reincarnation
- [x] Content in JSON, validation, balance simulator, time skip, save export/import
- [x] Health and lifespan balance pass, inventory (pills, equipment), market
- [x] Methods and paths: mastery levels, root affinity, tribulations, evolution
- [x] Sect ranks and missions: three sects, five ranks each, mission board, promotion trials
- [x] Relationships and heirs: partner, children, bloodline
- [x] Karma upgrade tree with good, wicked and balanced paths
- [x] Achievements
- [x] More events (300+ now, including people, sect and mission chains) and more gear, arts and realms. Always welcome: more of them
- [x] Polish: tutorial, generated sound and music, text size, installable offline app (PWA)
- [x] Talents, the System menu and quests, automatic battles, the age-18 tournament with contracts, proposals
- [ ] Translations

## License

[MIT](LICENSE). Use it, change it, share it.
