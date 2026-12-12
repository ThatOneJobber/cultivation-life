extends Node
## Handles versioned save serialization, atomic writes with rolling backups,
## validation, corrupt-save fallback, and legacy web JSON import/export.

const JsonHelper = preload("res://scripts/core/json_helper.gd")
const SaveMigrator = preload("res://scripts/core/save_migrator.gd")

const DEFAULT_SAVE_DIR: String = "user://saves"
const DEFAULT_SLOT: String = "slot_0"

var save_dir: String = DEFAULT_SAVE_DIR


func set_save_dir(dir_path: String) -> void:
	save_dir = dir_path


func slot_path(slot_name: String = DEFAULT_SLOT) -> String:
	return save_dir.path_join("%s.json" % slot_name)


func backup_path(slot_name: String = DEFAULT_SLOT) -> String:
	return save_dir.path_join("%s.bak" % slot_name)


func temp_path(slot_name: String = DEFAULT_SLOT) -> String:
	return save_dir.path_join("%s.tmp" % slot_name)


func has_save(slot_name: String = DEFAULT_SLOT) -> bool:
	return FileAccess.file_exists(slot_path(slot_name)) or FileAccess.file_exists(backup_path(slot_name))


func save_game(slot_name: String = DEFAULT_SLOT) -> bool:
	if not GameState.has_active_life():
		EventBus.save_failed.emit(slot_name, "No active life to save.")
		return false

	var ensure_err := DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(save_dir))
	if ensure_err != OK and ensure_err != ERR_ALREADY_EXISTS:
		EventBus.save_failed.emit(slot_name, "Failed to create save directory (%d)." % ensure_err)
		return false

	var payload := build_save_envelope()
	var json_text := JSON.stringify(payload, "  ")
	if json_text.is_empty():
		EventBus.save_failed.emit(slot_name, "Failed to serialize save payload.")
		return false

	var tmp := temp_path(slot_name)
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		EventBus.save_failed.emit(slot_name, "Cannot open temporary save file.")
		return false
	f.store_string(json_text)
	f.close()

	# Verify temp file parses cleanly before rotating
	var verify_text := FileAccess.get_file_as_string(tmp)
	var verify_json := JSON.new()
	if verify_json.parse(verify_text) != OK or not SaveMigrator.is_valid_raw_save(verify_json.data):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(tmp))
		EventBus.save_failed.emit(slot_name, "Save verification failed after write.")
		return false

	var main_abs := ProjectSettings.globalize_path(slot_path(slot_name))
	var bak_abs := ProjectSettings.globalize_path(backup_path(slot_name))
	var tmp_abs := ProjectSettings.globalize_path(tmp)
	var moved_to_bak := false

	if FileAccess.file_exists(slot_path(slot_name)):
		if FileAccess.file_exists(backup_path(slot_name)):
			var bak_stage_abs := bak_abs + ".old"
			if FileAccess.file_exists(bak_stage_abs):
				DirAccess.remove_absolute(bak_stage_abs)
			if DirAccess.rename_absolute(bak_abs, bak_stage_abs) != OK:
				DirAccess.remove_absolute(tmp_abs)
				EventBus.save_failed.emit(slot_name, "Failed to stage previous backup.")
				return false
			if DirAccess.rename_absolute(main_abs, bak_abs) != OK:
				DirAccess.rename_absolute(bak_stage_abs, bak_abs)
				DirAccess.remove_absolute(tmp_abs)
				EventBus.save_failed.emit(slot_name, "Failed to rotate save backup.")
				return false
			DirAccess.remove_absolute(bak_stage_abs)
			moved_to_bak = true
		else:
			if DirAccess.rename_absolute(main_abs, bak_abs) != OK:
				DirAccess.remove_absolute(tmp_abs)
				EventBus.save_failed.emit(slot_name, "Failed to create save backup.")
				return false
			moved_to_bak = true

	var rename_err := DirAccess.rename_absolute(tmp_abs, main_abs)
	if rename_err != OK:
		if moved_to_bak and FileAccess.file_exists(backup_path(slot_name)):
			DirAccess.rename_absolute(bak_abs, main_abs)
		DirAccess.remove_absolute(tmp_abs)
		EventBus.save_failed.emit(slot_name, "Failed to finalize save file (%d)." % rename_err)
		return false

	EventBus.save_completed.emit(slot_name, slot_path(slot_name))
	return true


func load_game(slot_name: String = DEFAULT_SLOT) -> bool:
	var primary := slot_path(slot_name)
	var backup := backup_path(slot_name)

	if FileAccess.file_exists(primary):
		var err := import_save_text(FileAccess.get_file_as_string(primary), false)
		if err.is_empty():
			EventBus.load_completed.emit(slot_name, _last_was_migrated)
			return true

	if FileAccess.file_exists(backup):
		var bak_err := import_save_text(FileAccess.get_file_as_string(backup), false)
		if bak_err.is_empty():
			EventBus.status_message.emit("Primary save was corrupted; restored from backup.", "warning")
			EventBus.load_completed.emit(slot_name, _last_was_migrated)
			return true

	EventBus.load_failed.emit(slot_name, "No valid save file found.")
	return false


func delete_save(slot_name: String = DEFAULT_SLOT) -> void:
	for p in [slot_path(slot_name), backup_path(slot_name), temp_path(slot_name)]:
		if FileAccess.file_exists(p):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(p))


func build_save_envelope() -> Dictionary:
	return {
		"game": "cultivation-life",
		"save_version": SaveMigrator.CURRENT_SAVE_VERSION,
		"engine": "godot4",
		"app_version": str(ProjectSettings.get_setting("application/config/version", "0.22.0-phase0")),
		"saved_at_unix": int(Time.get_unix_time_from_system()),
		"meta": GameState.meta.duplicate(true),
		"player": GameState.player.duplicate(true),
		"world": GameState.world.duplicate(true),
	}


func export_save_text() -> String:
	if not GameState.has_active_life():
		return ""
	return JSON.stringify(build_save_envelope(), "  ")


var _last_was_migrated: bool = false


## Imports either a Godot v2 save or a web v1 export save.
## Returns empty string on success, or a human-readable error message.
func import_save_text(raw_text: String, persist_immediately: bool = true) -> String:
	if raw_text.strip_edges().is_empty():
		return "Save file is empty."

	var json := JSON.new()
	if json.parse(raw_text) != OK:
		return "That file is not valid JSON."

	var normalized_raw: Variant = JsonHelper.normalize_numbers(json.data)
	if SaveMigrator.is_future_save_version(normalized_raw):
		return "This save was created with a newer version of Cultivation Life."
	if not SaveMigrator.is_valid_raw_save(normalized_raw):
		return "That file does not look like a Cultivation Life save."

	var migrated := SaveMigrator.migrate_to_v2(normalized_raw as Dictionary)
	_last_was_migrated = bool(migrated.get("was_migrated", false))
	GameState.set_session(migrated["player"], migrated["meta"], migrated.get("world", {}), true)

	if persist_immediately and not save_game(DEFAULT_SLOT):
		return "Failed to write imported save to disk."

	EventBus.life_loaded.emit(GameState.player, GameState.meta)
	return ""


## Reads and normalizes persistent meta from an existing save slot without
## loading the full player session (prevents wiping karma/upgrades on New Life).
func read_persisted_meta(slot_name: String = DEFAULT_SLOT) -> Dictionary:
	for path in [slot_path(slot_name), backup_path(slot_name)]:
		if not FileAccess.file_exists(path):
			continue
		var json := JSON.new()
		if json.parse(FileAccess.get_file_as_string(path)) != OK:
			continue
		var normalized: Variant = JsonHelper.normalize_numbers(json.data)
		if not SaveMigrator.is_valid_raw_save(normalized):
			continue
		var d: Dictionary = normalized
		var raw_meta: Variant = d.get("meta", {})
		if typeof(raw_meta) == TYPE_DICTIONARY:
			return SaveMigrator.normalize_meta((raw_meta as Dictionary).duplicate(true))
	return {}


func get_save_preview(slot_name: String = DEFAULT_SLOT) -> Dictionary:
	for path in [slot_path(slot_name), backup_path(slot_name)]:
		if not FileAccess.file_exists(path):
			continue
		var json := JSON.new()
		if json.parse(FileAccess.get_file_as_string(path)) != OK:
			continue
		var normalized: Variant = JsonHelper.normalize_numbers(json.data)
		if not SaveMigrator.is_valid_raw_save(normalized):
			continue
		var d: Dictionary = normalized
		var p: Dictionary = d.get("player", d.get("p", {}))
		var m: Dictionary = d.get("meta", {})
		return {
			"valid": true,
			"name": str(p.get("name", "Unknown")),
			"age": int(p.get("age", 0)),
			"realm": int(p.get("realm", 0)),
			"lives": int(m.get("lives", 1)),
			"karma": int(m.get("karma", 0)),
			"alive": bool(p.get("alive", true)),
		}
	return {"valid": false}
