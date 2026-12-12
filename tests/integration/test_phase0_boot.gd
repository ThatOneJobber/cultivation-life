extends "res://tests/test_case.gd"
## End-to-end Phase 0 integration test: core initialization, scene instantiation,
## new life -> time advance -> save -> reset -> continue reload.

const TEST_SAVE_DIR := "user://test_saves_phase0_int"


func run() -> void:
	SaveManager.set_save_dir(TEST_SAVE_DIR)
	SaveManager.delete_save()
	GameState.reset_all()

	assert_true(GameManager.initialize_core(), "GameManager.initialize_core succeeds")
	var p := GameManager.start_new_life(false)
	assert_true(GameState.has_active_life(), "active life created")
	assert_eq(int(GameState.meta["lives"]), 1, "life counter incremented to 1")
	assert_true(SaveManager.has_save(), "start_new_life persists initial save")

	var preview := SaveManager.get_save_preview()
	assert_true(bool(preview.get("valid", false)), "save preview is valid")
	assert_eq(str(preview.get("name", "")), str(p["name"]), "preview matches character name")

	assert_true(GameManager.advance_one_year(), "GameManager.advance_one_year succeeds")
	assert_eq(GameState.get_age(), 1, "age updated to 1")

	GameState.reset_all()
	assert_false(GameState.has_active_life(), "state cleared")
	assert_true(GameManager.continue_saved_life(false), "continue_saved_life reloads save")
	assert_eq(GameState.get_age(), 1, "reloaded life preserves age 1")

	# Verify scenes load and instantiate cleanly without script/resource errors
	for scene_path in [
		"res://scenes/boot/boot.tscn",
		"res://scenes/main_menu/main_menu.tscn",
		"res://scenes/life_simulation/life_simulation.tscn",
	]:
		var packed: PackedScene = load(scene_path)
		assert_true(packed != null, "scene loads: %s" % scene_path)
		if packed != null:
			var inst := packed.instantiate()
			assert_true(inst != null, "scene instantiates: %s" % scene_path)
			if inst != null:
				inst.free()

	SaveManager.delete_save()
	SaveManager.set_save_dir(SaveManager.DEFAULT_SAVE_DIR)
