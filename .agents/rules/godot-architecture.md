# Rule: Godot Architecture

Applies to every Godot-side change after the audit is approved.

1. Target engine is Godot 4.x with GDScript. Do not introduce C#, GDNative plugins, or third-party runtimes without explicit approval.
2. Follow the target directory structure from Part 4 of CULTIVATION_LIFE_ANTIGRAVITY_PACK.md (scenes/, scripts/, data/, assets/, tests/, docs/).
3. Core systems live in `scripts/core/` (GameManager, GameState, TimeManager, EventBus, SaveManager, ContentRegistry, EventResolver, WorldSimulator).
4. Gameplay rules live in `scripts/simulation/` and `scripts/systems/`. Never put gameplay rules in scene scripts or UI scripts.
5. Cross-system communication goes through the EventBus. No direct references between unrelated systems.
6. Data-driven content lives in `data/` as JSON or Godot Resources. Use stable string IDs for content references.
7. UI scenes only read state and dispatch gameplay commands. UI must never directly mutate character statistics.
8. Use the command pattern: Player Input → Gameplay Command → System Validation → State Update → Events → UI Refresh → Save.
9. All save data is versioned. SaveManager must handle old versions and invalid saves safely.
10. Document every architectural decision in `docs/architecture/` and `docs/DECISIONS.md`.
