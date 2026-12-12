---
name: godot-feature-development
description: Implements an approved development phase for Cultivation Life following the project architecture and AGENTS.md rules. Use this to start Phase 0 and every subsequent phase.
---

# Godot Feature Development

## Preconditions

- Repository audit is approved.
- Migration plan is approved.
- The specific phase you are about to implement is explicitly named by the human.

## Before coding

1. Inspect existing relevant files.
2. Review `docs/architecture/` and `AGENTS.md`.
3. Identify dependencies and systems that must be preserved.
4. Explain the implementation approach.
5. Create a detailed task plan and acceptance criteria.
6. Wait for approval if the plan is non-trivial.

## During implementation

- Follow the target architecture (Part 4 of the pack).
- Reuse existing systems where appropriate.
- No unnecessary rewrites.
- Modular scripts. Gameplay rules separate from UI.
- Data-driven content in `data/`.
- Maintain Android compatibility.
- No new external dependencies without approval.

## After implementation

1. Run relevant automated tests.
2. Check for project and runtime errors.
3. Test the affected gameplay in the running project.
4. Verify save/load behaviour.
5. Verify existing functionality has not regressed.
6. Fix failures before finishing.
7. Update `docs/ARCHITECTURE.md`, `docs/GAMEPLAY_RULES.md`, `docs/FEATURE_STATUS.md`, `docs/TESTING.md`.

## Final report (in chat)

Provide: implemented functionality, files created, files modified, tests performed, test results, known issues, remaining tasks, recommended next phase.

**Never claim completion if acceptance criteria are not met.**
