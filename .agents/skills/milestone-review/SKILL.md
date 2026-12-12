---
name: milestone-review
description: Reviews a completed development milestone as an independent senior game developer. Read-only — does not modify files. Use after every phase is implemented and before moving to the next.
---

# Milestone Review

## Constraints

- **Do not modify any files.** This is a review, not a fix.
- Report findings only.

## Evaluation dimensions

### Architecture
Separated systems? Circular dependencies? Misused global state? Oversized scripts? Extensible design?

### Gameplay
Consistent rules? Systems interact correctly? Player choices meaningful? Progression can get stuck? Edge cases handled?

### Persistence
Save/load preserves complete state? Save versions tracked? Invalid saves handled safely? Fields validated?

### Performance
Expensive per-frame operations? Efficient NPC updates? Appropriate resource loading? Mobile performance addressed?

### Visuals and UX
Interfaces readable? Touch controls usable? Visual direction consistent? Feedback clear?

## Output

Produce a review report containing:

1. Critical bugs.
2. Major issues.
3. Minor issues.
4. Architecture concerns.
5. Performance concerns.
6. Security / data-integrity concerns.
7. Recommended improvements.
8. Release blockers.

Do not silently change files during the review.
