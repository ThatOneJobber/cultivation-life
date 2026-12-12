extends Node
## Coordinates application startup, session lifecycle, settings, and scene transitions.
## UI controllers dispatch commands here rather than mutating GameState directly.

const SCENE_MAIN_MENU: String = "res://scenes/main_menu/main_menu.tscn"
const SCENE_LIFE_SIM: String = "res://scenes/life_simulation/life_simulation.tscn"
const SETTINGS_PATH: String = "user://settings.cfg"

var is_initialized: bool = false
var settings: Dictionary = {
	"sound": true,
	"music": false,
	"text_size": 0,
	"system": true,
}

var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	_rng.randomize()
	load_settings()


func initialize_core() -> bool:
	if is_initialized and ContentRegistry.is_loaded:
		return true
	var ok := ContentRegistry.load_all()
	is_initialized = ok
	if ok:
		EventBus.game_initialized.emit()
	return ok


func start_new_life(navigate_to_game: bool = true) -> Dictionary:
	if not ContentRegistry.is_loaded:
		initialize_core()

	if not GameState.meta_hydrated and SaveManager.has_save():
		var saved_meta := SaveManager.read_persisted_meta()
		if not saved_meta.is_empty():
			GameState.meta = saved_meta
			GameState.meta_hydrated = true
	if GameState.meta.is_empty():
		GameState.meta = GameState.create_default_meta()
	GameState.meta["lives"] = int(GameState.meta.get("lives", 0)) + 1
	GameState.meta_hydrated = true

	var names: Array = ContentRegistry.flavor.get("names", ["Li Wei"])
	var chosen_name := str(names[_rng.randi_range(0, names.size() - 1)]) if not names.is_empty() else "Li Wei"
	var gender := "male" if _rng.randf() < 0.5 else "female"
	var root_count: int = maxi(1, ContentRegistry.roots.size())
	var root_index := _rng.randi_range(0, root_count - 1)

	var p := GameState.create_blank_player(chosen_name, gender, root_index)
	var lifespan := 60 + _rng.randi_range(0, 20)
	p["lifespan"] = lifespan
	GameState.set_session(p, GameState.meta)

	var root_name := "Mortal"
	if root_index < ContentRegistry.roots.size():
		root_name = str(ContentRegistry.roots[root_index].get("name", "Mortal"))
	GameState.add_log("Born into a new life as %s. Spiritual root: %s." % [chosen_name, root_name], "sys")

	SaveManager.save_game()
	EventBus.new_life_started.emit(GameState.player, GameState.meta)

	if navigate_to_game:
		change_scene(SCENE_LIFE_SIM)
	return GameState.player


func continue_saved_life(navigate_to_game: bool = true) -> bool:
	if not ContentRegistry.is_loaded:
		initialize_core()
	if not SaveManager.load_game():
		return false
	if navigate_to_game:
		change_scene(SCENE_LIFE_SIM)
	return true


func import_save_and_play(raw_text: String, navigate_to_game: bool = true) -> String:
	if not ContentRegistry.is_loaded:
		initialize_core()
	var err := SaveManager.import_save_text(raw_text, true)
	if err.is_empty() and navigate_to_game:
		change_scene(SCENE_LIFE_SIM)
	return err


func advance_one_year() -> bool:
	var advanced := TimeManager.advance_years(1)
	if advanced <= 0:
		return false
	GameState.add_log("A quiet year passes.", "dim")
	SaveManager.save_game()
	return true


func reset_all_progress() -> void:
	SaveManager.delete_save()
	GameState.reset_all()


func return_to_main_menu() -> void:
	change_scene(SCENE_MAIN_MENU)


func change_scene(scene_path: String) -> void:
	EventBus.scene_change_requested.emit(scene_path)
	if get_tree() != null:
		var err := get_tree().change_scene_to_file(scene_path)
		if err != OK:
			EventBus.status_message.emit("Failed to open scene (%d): %s" % [err, scene_path], "error")


func get_setting(key: String, default_value: Variant = null) -> Variant:
	return settings.get(key, default_value)


func set_setting(key: String, value: Variant) -> void:
	settings[key] = value
	save_settings()
	EventBus.settings_changed.emit(key, value)


func load_settings() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(SETTINGS_PATH) != OK:
		return
	for k in settings.keys():
		var val: Variant = cfg.get_value("preferences", k, settings[k])
		if typeof(val) == typeof(settings[k]):
			settings[k] = val


func save_settings() -> void:
	var cfg := ConfigFile.new()
	for k in settings.keys():
		cfg.set_value("preferences", k, settings[k])
	cfg.save(SETTINGS_PATH)
