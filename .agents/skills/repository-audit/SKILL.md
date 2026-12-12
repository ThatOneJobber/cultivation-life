---
name: repository-audit
description: Audits the existing Cultivation Life repository and produces the seven required audit documents. Use this as the FIRST prompt before any migration work begins.
---

# Repository Audit — Cultivation Life

## Purpose

Produce a complete, non-destructive documentation snapshot of https://github.com/ThatOneJobber/cultivation-life before any migration work begins.

## Non-negotiable constraints

- **Do not begin rewriting the game.**
- **Do not delete or replace existing files.**
- **Do not assume** the technology stack, features, game mechanics, architecture, or current implementation.
- Inspect the actual repository and report only what you find.
- Clearly distinguish verified facts from recommendations and assumptions.
- **STOP after the audit.** Do not begin the Godot migration until the audit is reviewed and approved.

## Steps

### Step 1 — Repository Inspection

Inspect: project directory structure, README and documentation, main entry points, programming languages, frameworks and dependencies, existing game systems, UI implementation, data structures, save and load implementation, assets and resources, build and deployment process, existing tests.

Run the existing project if the environment supports it. If it cannot be executed, explain exactly why.

### Step 2 — Gameplay Analysis

Investigate (document only what you actually find): character generation, attributes, cultivation, realms and progression, events and choices, relationships, NPCs, sects and factions, inventory, equipment, combat, aging, death, reincarnation, achievements, world simulation, save data.

For each system, explain: what it does, where it is implemented (file paths + function/class names), how it works, what other systems depend on it, and whether it should be preserved / ported / improved / removed.

### Step 3 — Technical Assessment

Determine whether each part of the current implementation can be: reused directly, adapted into a separate simulation library, converted into Godot scripts, or replaced with a new implementation. Assess cost and risks of each.

### Step 4 — Migration Strategy

Identify: features that can be reused, features that require porting, features requiring redesign, features to postpone, potential save compatibility problems, external dependencies to replace, and major technical risks.

## Required output documents

Create these exactly-named files inside `docs/audit/`:

1. `REPOSITORY_AUDIT.md`
2. `EXISTING_FEATURES.md`
3. `GAMEPLAY_SYSTEMS_MAP.md`
4. `TECHNICAL_ASSESSMENT.md`
5. `MIGRATION_STRATEGY.md`
6. `FEATURE_PARITY_CHECKLIST.md`
7. `TECHNICAL_RISKS.md`

Each document must be based on actual repository evidence. Include file paths and relevant function or class names. Distinguish verified facts from recommendations and assumptions.

## Final report (in chat)

Provide: existing technology stack, current architecture, list of existing gameplay systems, features worth preserving, recommended migration architecture, estimated complexity, recommended implementation order, and immediate next steps.

**Then stop. Await human approval.**
