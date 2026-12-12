# Architecture — Cultivation Life (Godot 4)

**Engine:** Godot `4.8.stable.official.6b1d9928d` (GDScript, GL Compatibility renderer)  
**Platforms:** PC & Android (offline-first)

---

## 1. Core Architectural Rule

Gameplay rules live strictly outside UI scenes. Presentation scripts read state and dispatch commands:

```text
Player Input → Gameplay Command → System Validation → State Update → EventBus Signal → UI Refresh → Save
```

---

## 2. Autoload Core Layer (`scripts/core/`)

Autoload initialization order in `project.godot`:
1. **`EventBus`** (`scripts/core/event_bus.gd`) — Central typed signal hub (`content_loaded`, `new_life_started`, `life_loaded`, `year_advancing`, `year_advanced`, `save_completed`, `load_completed`, etc.). Zero dependencies.
2. **`ContentRegistry`** (`scripts/core/content_registry.gd`) — Loads and validates 21 root JSON datasets + 33 active event JSON files (`407` active events) from `res://data/`. Excludes orphaned `data/techniques.json` and `data/events/techniques.json`. Normalizes JSON floats to `int` via `JsonHelper` (`scripts/core/json_helper.gd`).
3. **`GameState`** (`scripts/core/game_state.gd`) — Pure state container holding `meta`, `player`, and `world`. No disk I/O or UI access.
4. **`TimeManager`** (`scripts/core/time_manager.gd`) — Controls discrete yearly advancement (`advance_years`) and emits `year_advancing` / `year_advanced`.
5. **`SaveManager`** (`scripts/core/save_manager.gd`) — Versioned `save_version: 2` persistence in `user://saves/`, atomic `.tmp` + verify + `.bak` rotation, corrupt-save fallback, and `SaveMigrator` (`scripts/core/save_migrator.gd`) for web `version: 1` imports.
6. **`GameManager`** (`scripts/core/game_manager.gd`) — Coordinates boot initialization, `start_new_life`, `continue_saved_life`, `import_save_and_play`, `advance_one_year`, scene changes, and `ConfigFile` settings (`user://settings.cfg`).

---

## 3. Dependency Direction

- `EventBus`, `GameState`, `ContentRegistry`: no sibling dependencies.
- `TimeManager` → `GameState`, `EventBus`.
- `SaveManager` → `GameState`, `ContentRegistry`, `SaveMigrator`, `JsonHelper`, `EventBus`.
- `GameManager` → `ContentRegistry`, `GameState`, `TimeManager`, `SaveManager`, `EventBus`.
- `scripts/ui/*` → reads `GameState`/`ContentRegistry`/`SaveManager.get_save_preview()`, dispatches commands to `GameManager`/`SaveManager`, listens to `EventBus`.
