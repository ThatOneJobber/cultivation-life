extends Node
## Central EventBus for decoupled cross-system communication.
## No gameplay state is stored here; systems emit and subscribe to typed signals.

# Lifecycle & Content
signal content_loaded(summary: Dictionary)
signal content_validation_failed(errors: Array[String])
signal game_initialized()
signal scene_change_requested(scene_path: String)

# Session & Life Lifecycle
signal new_life_started(player: Dictionary, meta: Dictionary)
signal life_loaded(player: Dictionary, meta: Dictionary)
signal life_reset()

# Time & Simulation
signal year_advancing(current_age: int, target_age: int)
signal year_advanced(new_age: int, delta_years: int)

# Persistence
signal save_completed(slot_name: String, path: String)
signal save_failed(slot_name: String, reason: String)
signal load_completed(slot_name: String, was_migrated: bool)
signal load_failed(slot_name: String, reason: String)

# UI & Settings
signal status_message(message: String, severity: String)
signal settings_changed(key: String, value: Variant)
