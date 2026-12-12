# CULTIVATION LIFE
## Antigravity Development Instruction Pack

**Project:** Cultivation Life  
**Repository:** https://github.com/ThatOneJobber/cultivation-life  
**Target Engine:** Godot 4.x  
**Primary Language:** GDScript  
**Target Platforms:** Android and PC  
**Genre:** Hybrid Life Simulator + RPG  
**Development Approach:** Incremental migration and expansion

---

# PART 1 — MASTER PROJECT BRIEF

## 1.1 Project Vision

Develop Cultivation Life into a polished xianxia cultivation life simulator combined with an immersive RPG.

The existing GitHub project is the foundation. Its original gameplay, mechanics, content, and identity should be preserved wherever practical.

The objective is to evolve the project, not discard its existing identity.

The finished game should combine:

- Life simulation.
- Cultivation progression.
- Character development.
- Exploration.
- Real-time combat.
- Relationships.
- NPC simulation.
- Sects and factions.
- Quests and events.
- Inventory and equipment.
- Death, reincarnation, and legacy.

The player should experience the complete life of a cultivator, from their origins to their eventual death, ascension, or legacy.

## 1.2 Core Design Philosophy

The life simulator is the foundation.

The RPG systems should expand the experience rather than replace the original simulation.

The player should be able to:

- Make decisions that influence their lifetime.
- Experience consequences that emerge from their decisions.
- Explore the world directly.
- Fight enemies and encounter dangerous situations.
- Develop relationships with meaningful characters.
- Join factions and participate in politics.
- Cultivate through different paths.
- Build a legacy that survives their character.

Every major gameplay system should interact with other systems.

## 1.3 Technical Direction

Use the following technology decisions unless the repository audit establishes a compelling technical reason to revise them.

| Category | Decision |
|---|---|
| Engine | Godot 4.x |
| Language | GDScript |
| Rendering | 2D with selective 2.5D effects |
| UI | Godot Control nodes |
| Data | JSON and Godot Resources |
| Save system | Versioned save files |
| Platforms | Android and PC |
| Version control | Git |
| Architecture | Modular, event-driven, data-driven |
| Internet requirement | Offline-first |

Do not introduce unnecessary external services, paid APIs, or online dependencies.

## 1.4 Visual Direction

The target aesthetic is an illustrated xianxia RPG.

Use:

- Painterly fantasy environments.
- Detailed character portraits.
- Top-down or isometric exploration.
- Animated cultivation effects.
- Atmospheric lighting.
- Readable combat effects.
- Elegant Chinese fantasy-inspired UI.
- Jade, parchment, dark wood, and restrained gold accents.

The game should have a consistent visual identity.

Do not combine unrelated art styles simply because assets are available.

---

# PART 2 — PERMANENT AGENT RULES

Create an `AGENTS.md` file in the project root containing the following rules.

## Project Protection

1. Always inspect existing code before modifying it.
2. Never assume a feature does not exist without checking.
3. Never delete existing gameplay systems without explicit justification.
4. Preserve original gameplay mechanics and content wherever practical.
5. Do not perform a complete rewrite without presenting a migration plan.
6. Do not overwrite the original implementation during migration.
7. Use Git commits or checkpoints after each significant milestone.
8. Do not commit secrets, credentials, or personal information.

## Architecture

1. Keep gameplay logic separate from presentation.
2. Keep simulation systems independent from UI scenes.
3. Use modular systems with clear responsibilities.
4. Avoid giant scripts containing unrelated functionality.
5. Use signals or a central event bus for cross-system communication.
6. Keep game content data-driven.
7. Use stable IDs for content references.
8. Avoid hard-coded gameplay values when configurable definitions are appropriate.
9. Avoid circular dependencies between gameplay systems.
10. Document important architectural decisions.

## Gameplay

1. Preserve the life-simulation identity.
2. Make the RPG systems interact with the life simulator.
3. Make time advancement consistent across all systems.
4. Ensure major player actions have meaningful consequences.
5. Make cultivation progression understandable and balanced.
6. Avoid unnecessary grind.
7. Make multiple character builds and cultivation paths viable.
8. Ensure NPCs and factions react to important player actions.
9. Support long-term character progression.
10. Ensure death and legacy systems are meaningful.

## Code Quality

1. Use clear GDScript naming conventions.
2. Add type annotations where practical.
3. Prefer small, focused functions.
4. Validate external and serialized data.
5. Handle missing or invalid data safely.
6. Avoid unnecessary global state.
7. Write automated tests for important game rules.
8. Run the relevant tests after every significant change.
9. Fix errors before declaring a task complete.
10. Never claim something works without verifying it.

## Platform Requirements

1. Design interfaces for touchscreen and mouse input.
2. Keep Android performance in mind.
3. Avoid unnecessary per-frame simulation.
4. Use efficient scene and resource loading.
5. Keep core gameplay available offline.
6. Test both desktop and Android configurations.
7. Avoid desktop-only interaction assumptions.

## Agent Behaviour

Before implementing a substantial feature:

1. Inspect relevant existing code.
2. Explain the proposed implementation.
3. Identify affected systems.
4. Identify potential regressions.
5. Create an implementation plan.
6. Define acceptance criteria.

After implementation:

1. Run tests.
2. Inspect errors and warnings.
3. Verify the affected gameplay.
4. Report changed files.
5. Report remaining limitations.
6. Update relevant documentation.

Do not silently skip failed tests.

---

# PART 3 — INITIAL REPOSITORY AUDIT PROMPT

This is the FIRST prompt to give Antigravity.

Do not ask it to build the game yet.

## PROMPT: AUDIT THE EXISTING CULTIVATION LIFE REPOSITORY

You are the lead software architect responsible for transforming an existing game called Cultivation Life into a hybrid cultivation life simulator and RPG.

Repository:

https://github.com/ThatOneJobber/cultivation-life

Your first responsibility is to understand the existing project.

IMPORTANT:

Do not begin rewriting the game.

Do not delete or replace existing files.

Do not assume the technology stack, features, game mechanics, architecture, or current implementation.

Inspect the actual repository and report what you find.

### Step 1 — Repository Inspection

Inspect:

- Project directory structure.
- README and documentation.
- Main entry points.
- Programming languages.
- Frameworks and dependencies.
- Existing game systems.
- UI implementation.
- Data structures.
- Save and load implementation.
- Assets and resources.
- Build and deployment process.
- Existing tests.

Run the existing project if the environment supports it.

If it cannot be executed, explain exactly why.

### Step 2 — Gameplay Analysis

Identify every existing gameplay system.

Investigate:

- Character generation.
- Character attributes.
- Cultivation.
- Realms and progression.
- Events and choices.
- Relationships.
- NPCs.
- Sects and factions.
- Inventory.
- Equipment.
- Combat.
- Aging.
- Death.
- Reincarnation.
- Achievements.
- World simulation.
- Save data.

Only document systems that you actually find.

For each system, explain:

- What it does.
- Where it is implemented.
- How it works.
- What other systems depend on it.
- Whether it should be preserved, ported, improved, or removed.

### Step 3 — Technical Assessment

Determine whether the current implementation can be:

- Reused directly.
- Adapted into a separate simulation library.
- Converted into Godot scripts.
- Replaced with a new implementation.

Assess the cost and risks of each approach.

The intended final engine is Godot 4 with GDScript.

### Step 4 — Migration Strategy

Create a migration strategy that preserves existing functionality.

Identify:

- Features that can be reused.
- Features that require porting.
- Features requiring redesign.
- Features that should be postponed.
- Potential save compatibility problems.
- External dependencies that must be replaced.
- Major technical risks.

### Step 5 — Required Audit Documents

Create these documents in a new `docs/audit/` directory:

1. `REPOSITORY_AUDIT.md`
2. `EXISTING_FEATURES.md`
3. `GAMEPLAY_SYSTEMS_MAP.md`
4. `TECHNICAL_ASSESSMENT.md`
5. `MIGRATION_STRATEGY.md`
6. `FEATURE_PARITY_CHECKLIST.md`
7. `TECHNICAL_RISKS.md`

Each document must be based on actual repository evidence.

When discussing existing code, include file paths and relevant function or class names.

Clearly distinguish verified facts from recommendations and assumptions.

### Step 6 — Final Report

At the end, provide:

- Existing technology stack.
- Current architecture.
- List of existing gameplay systems.
- Features worth preserving.
- Recommended migration architecture.
- Estimated complexity.
- Recommended implementation order.
- Immediate next steps.

STOP AFTER COMPLETING THE AUDIT.

Do not begin the Godot migration until the audit has been reviewed and approved.

---

# PART 4 — TARGET GODOT ARCHITECTURE

After the audit, establish the following architecture.

The exact directory structure can be adjusted based on findings, but the responsibilities should remain separate.

```text
CultivationLife/
│
├── project.godot
│
├── scenes/
│   ├── boot/
│   ├── main_menu/
│   ├── character_creation/
│   ├── life_simulation/
│   ├── world_map/
│   ├── exploration/
│   ├── combat/
│   ├── cultivation/
│   ├── sect/
│   └── ui/
│
├── scripts/
│   ├── core/
│   ├── simulation/
│   ├── systems/
│   ├── entities/
│   └── ui/
│
├── data/
│   ├── characters/
│   ├── realms/
│   ├── techniques/
│   ├── events/
│   ├── items/
│   ├── locations/
│   ├── factions/
│   └── quests/
│
├── assets/
│   ├── characters/
│   ├── portraits/
│   ├── environments/
│   ├── animations/
│   ├── effects/
│   ├── icons/
│   ├── audio/
│   └── fonts/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── simulation/
│   └── save_compatibility/
│
└── docs/
    ├── audit/
    ├── architecture/
    ├── gameplay/
    └── development/
```

## Core Systems

### GameManager

Coordinates game sessions and transitions.

### GameState

Holds current player, world, and session state.

### TimeManager

Controls time advancement.

### EventBus

Allows independent systems to communicate.

### SaveManager

Handles serialization, versioning, loading, and backups.

### ContentRegistry

Loads and validates data-driven content.

### EventResolver

Evaluates event conditions and applies consequences.

### WorldSimulator

Updates NPCs, factions, regions, and world events.

### UI Controllers

Convert player input into gameplay commands and display updated state.

## Architectural Rule

The UI must not directly change important character statistics.

Use this pattern:

Player Input → Gameplay Command → System Validation → State Update → Events → UI Refresh → Save.

---

# PART 5 — GAMEPLAY DEVELOPMENT PHASES

Develop one phase at a time.

Do not attempt to implement every system in one operation.

## PHASE 0 — Migration Foundation

### Objective

Create a stable Godot foundation while preserving the original repository.

### Tasks

- Create the Godot project.
- Establish the project directory structure.
- Configure Git.
- Create permanent agent rules.
- Set up basic application startup.
- Create the main menu.
- Implement GameManager.
- Implement GameState.
- Implement TimeManager.
- Implement EventBus.
- Implement SaveManager.
- Create architecture documentation.

### Acceptance Criteria

- The Godot project opens successfully.
- The application starts without errors.
- Main menu navigation works.
- Core managers initialize correctly.
- Git history preserves the original implementation.
- Basic save and load functionality works.

Do not start large gameplay systems until this foundation passes verification.

## PHASE 1 — Character Creation and Life Simulation

### Objective

Reproduce the original game's core life-simulation experience.

### Systems

- Character generation.
- Origins and backgrounds.
- Family.
- Attributes.
- Personality.
- Talent.
- Age.
- Life events.
- Choices and consequences.
- Relationships.
- Character status.

### Acceptance Criteria

- The player can create a character.
- Character information is stored correctly.
- Life events can be triggered.
- Choices produce measurable consequences.
- Time advancement updates age.
- The character can be saved and loaded.
- Existing relevant gameplay features are preserved.

## PHASE 2 — Cultivation System

### Objective

Create a complete and expandable cultivation progression system.

### Systems

- Qi gathering.
- Qi capacity.
- Cultivation methods.
- Spiritual roots.
- Comprehension.
- Physiques.
- Meridians.
- Cultivation stages.
- Breakthroughs.
- Tribulations.
- Injuries.
- Heart demons.
- Cultivation techniques.

### Acceptance Criteria

- The player can cultivate.
- Qi accumulation follows documented rules.
- Realm progression works.
- Breakthrough requirements are validated.
- Failed breakthroughs have appropriate consequences.
- Different cultivation paths can be supported.
- All progression persists after loading.

## PHASE 3 — Events and Relationships

### Objective

Create an interconnected narrative and relationship system.

### Systems

- Event conditions.
- Event choices.
- Event outcomes.
- Relationship values.
- Friendship.
- Rivalry.
- Family.
- Romance where appropriate.
- Reputation.
- Character memories.
- Follow-up events.

### Acceptance Criteria

- Events can depend on player attributes and world state.
- NPC relationships change from player actions.
- Important interactions can influence later events.
- Events do not produce contradictory state.
- Event definitions are data-driven.

## PHASE 4 — World Map and Exploration

### Objective

Transition from a primarily menu-driven experience to direct RPG exploration.

### Initial Content

Create one complete starting region containing:

- One village.
- One town.
- One forest.
- One mountain area.
- One sect location.
- Several NPCs.
- A few resource-gathering locations.
- One dangerous encounter.

### Systems

- Player movement.
- Location transitions.
- Interactions.
- Resource gathering.
- Exploration events.
- Travel time.
- NPC placement.
- Discoveries.

### Acceptance Criteria

- The player can move through the starting region.
- Locations can be entered and exited.
- NPC interactions work.
- Exploration can trigger events.
- Time costs are applied consistently.
- The mobile interface supports movement and interaction.

## PHASE 5 — Combat and RPG Progression

### Objective

Introduce direct combat without replacing the life-simulation systems.

### Combat Systems

- Health.
- Qi.
- Basic attacks.
- Cultivation abilities.
- Dodge.
- Cooldowns.
- Enemy behaviour.
- Status effects.
- Weapons.
- Armor.
- Combat rewards.
- Retreat.
- Injury consequences.

### Initial Combat Scope

Start with:

- One player character.
- Three enemy archetypes.
- A small combat arena.
- Basic attacks.
- Three abilities.
- Simple enemy AI.
- Health and Qi management.
- Victory and defeat outcomes.

Expand only after the basic combat loop is enjoyable.

### Acceptance Criteria

- Combat starts and ends correctly.
- Player input is responsive.
- Enemy behaviour works.
- Abilities consume appropriate resources.
- Victory and defeat update the simulation.
- Combat rewards and consequences are saved.

## PHASE 6 — Inventory, Equipment and Crafting

### Objective

Create meaningful RPG equipment and item progression.

### Systems

- Inventory.
- Item categories.
- Equipment slots.
- Weapons.
- Armor.
- Artifacts.
- Consumables.
- Pills.
- Materials.
- Alchemy.
- Forging.
- Crafting recipes.
- Item rarity.

### Acceptance Criteria

- Items can be obtained and stored.
- Equipment affects gameplay statistics.
- Consumables work correctly.
- Crafting follows validated recipes.
- Item data is editable without rewriting gameplay code.

## PHASE 7 — Sects and Factions

### Objective

Make sects and factions meaningful social and progression systems.

### Systems

- Sect membership.
- Sect ranks.
- Contribution.
- Missions.
- Disciples.
- Masters.
- Elders.
- Rivalries.
- Sect reputation.
- Sect politics.
- Tournaments.
- Faction relationships.

### Acceptance Criteria

- The player can join a sect.
- Rank progression works.
- Sect membership changes available activities.
- Faction relationships respond to actions.
- Sect events can influence life progression.

## PHASE 8 — Living World and NPC Simulation

### Objective

Create a world that continues changing around the player.

### Systems

- NPC goals.
- NPC schedules.
- NPC memories.
- Relationships between NPCs.
- Faction activities.
- Regional events.
- NPC cultivation.
- NPC progression.
- NPC death.
- World history.

Use different simulation detail levels for active, nearby, and distant locations.

Do not simulate every NPC every frame.

### Acceptance Criteria

- NPCs have persistent identities.
- Important NPCs can pursue goals.
- Relationships between NPCs can change.
- Major world events are recorded.
- NPCs can progress without direct player involvement.
- Long-term simulation remains performant.

## PHASE 9 — Death, Reincarnation and Legacy

### Objective

Make a character's life part of a larger generational experience.

### Systems

- Death.
- Life summaries.
- Inheritance.
- Family records.
- Disciples.
- Descendants.
- Legacy records.
- Reincarnation.
- Previous-life memories.
- Persistent world history.

### Acceptance Criteria

- Death concludes the current life correctly.
- Important achievements are recorded.
- Inheritance is calculated consistently.
- The player can begin another life.
- Legacy data survives save/load.
- Previous lives can influence future gameplay.

## PHASE 10 — Content Expansion and Release Preparation

### Objective

Create a polished first substantial release.

### Tasks

- Expand environments.
- Add NPCs.
- Add quests.
- Add events.
- Add cultivation content.
- Add equipment.
- Add combat encounters.
- Add sound.
- Add animations.
- Improve tutorials.
- Optimize Android.
- Test PC builds.
- Test save compatibility.
- Fix gameplay bugs.

### Acceptance Criteria

- A complete starting region is playable.
- Major gameplay systems work together.
- No critical save corruption issues remain.
- Android and PC builds are tested.
- The game has a consistent visual identity.
- The first-release feature list is documented.

---

# PART 6 — STANDARD IMPLEMENTATION PROMPT

Use this prompt whenever beginning an individual development phase.

## PROMPT: IMPLEMENT THE NEXT APPROVED DEVELOPMENT PHASE

You are continuing development of Cultivation Life.

Follow the project's AGENTS.md and existing architecture documentation.

Your task is to implement the approved development phase:

[INSERT PHASE AND FEATURE]

### Before Coding

1. Inspect existing relevant files.
2. Review the architecture.
3. Identify dependencies.
4. Identify existing functionality that must be preserved.
5. Explain the implementation approach.
6. Create a detailed task plan.
7. Define acceptance criteria.

Do not begin implementation until the plan is coherent.

### During Implementation

- Follow the existing architecture.
- Reuse existing systems where appropriate.
- Avoid unnecessary rewrites.
- Keep scripts modular.
- Keep gameplay rules separate from UI.
- Make data-driven content where appropriate.
- Maintain Android compatibility.
- Avoid introducing unnecessary dependencies.

### Testing

After implementation:

1. Run relevant automated tests.
2. Check project errors.
3. Check runtime errors.
4. Test relevant gameplay interactions.
5. Verify save/load behaviour.
6. Verify existing functionality has not regressed.
7. Fix failures before finishing.

### Documentation

Update:

- Architecture documentation.
- Gameplay documentation.
- Feature checklist.
- Development progress.

### Final Report

Provide:

- Implemented functionality.
- Files created.
- Files modified.
- Tests performed.
- Test results.
- Known issues.
- Remaining tasks.
- Recommended next phase.

Do not claim completion if acceptance criteria are not met.

---

# PART 7 — CODE REVIEW AND TESTING PROMPT

## PROMPT: REVIEW THE CURRENT DEVELOPMENT MILESTONE

Act as an independent senior game developer reviewing the current Cultivation Life implementation.

Do not automatically modify files.

Inspect the changes and evaluate:

### Architecture

- Are systems properly separated?
- Are there circular dependencies?
- Is global state being misused?
- Are there unnecessarily large scripts?
- Is the design extensible?

### Gameplay

- Are game rules consistent?
- Do systems interact correctly?
- Are player choices meaningful?
- Can progression become stuck?
- Are edge cases handled?

### Persistence

- Does save/load preserve the complete state?
- Are save versions tracked?
- Are invalid saves handled safely?
- Are important fields validated?

### Performance

- Are expensive operations performed every frame unnecessarily?
- Are NPC updates efficient?
- Are resources loaded appropriately?
- Are mobile performance concerns addressed?

### Visuals and UX

- Are interfaces readable?
- Are touch controls usable?
- Is the visual direction consistent?
- Is feedback clear?

### Output

Produce a review report containing:

1. Critical bugs.
2. Major issues.
3. Minor issues.
4. Architecture concerns.
5. Performance concerns.
6. Security or data-integrity concerns.
7. Recommended improvements.
8. Release blockers.

Do not silently change existing files during the review.

---

# PART 8 — VERTICAL SLICE PROMPT

## PROMPT: BUILD THE FIRST COMPLETE PLAYABLE CULTIVATION LIFE EXPERIENCE

After the core foundation and simulation systems are working, create the first vertical slice.

The vertical slice must include:

### Character

- Character creation.
- Background.
- Starting attributes.
- Starting cultivation talent.
- Character portrait.

### World

- One starting village.
- One forest.
- One mountain location.
- One sect.
- Several NPCs.

### Gameplay

- Time advancement.
- Cultivation.
- Basic breakthrough.
- Life events.
- NPC relationships.
- Exploration.
- Resource gathering.
- One combat encounter.
- Basic inventory.
- Saving and loading.

### Narrative

Create a short connected sequence:

1. The player begins their life in the starting village.
2. The player discovers their cultivation potential.
3. They meet an important NPC.
4. They have an opportunity to join a sect.
5. They encounter a dangerous situation in the forest.
6. They can resolve the encounter through combat or another valid choice.
7. Their decisions influence their reputation and relationships.
8. They experience a cultivation milestone.
9. Their life state can be saved and restored.

The vertical slice should demonstrate the complete hybrid identity of the game.

Do not expand into additional regions before this experience works.

---

# PART 9 — DEVELOPMENT MANAGEMENT

Maintain these documents throughout development:

| File | Purpose |
|---|---|
| AGENTS.md | Permanent project instructions |
| docs/ROADMAP.md | Development milestones |
| docs/FEATURE_STATUS.md | Feature completion |
| docs/ARCHITECTURE.md | System design |
| docs/GAMEPLAY_RULES.md | Gameplay formulas and rules |
| docs/DECISIONS.md | Important technical decisions |
| docs/TESTING.md | Test instructions and results |
| docs/KNOWN_ISSUES.md | Unresolved problems |
| docs/CONTENT_GUIDE.md | Content authoring standards |

After every milestone, update the feature checklist.

Use the following status labels:

- NOT STARTED
- IN PROGRESS
- IMPLEMENTED
- TESTED
- VERIFIED
- BLOCKED

A feature is not complete merely because its code exists.

It must be implemented, tested, and verified.

---

# PART 10 — FINAL INSTRUCTIONS

You are not building a generic cultivation RPG.

You are developing Cultivation Life.

Its defining identity is the combination of:

1. A meaningful cultivation life simulator.
2. An immersive RPG.
3. A living world.
4. A persistent narrative.
5. A generational legacy system.

The original project's identity and useful existing systems must be preserved.

The player should be able to experience an entire cultivation lifetime, make decisions, explore, fight, cultivate, form relationships, and leave a legacy.

Prioritize a complete, polished gameplay loop over a huge collection of unfinished features.

Build the game incrementally.

Verify everything.

Never sacrifice the original game's core identity merely to add more features.

**The ultimate goal is to make Cultivation Life feel like a world in which the player is actually living the life of a cultivator.**