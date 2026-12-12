# Cultivation Life — Permanent Agent Rules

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