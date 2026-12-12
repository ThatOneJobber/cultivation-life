extends "res://tests/test_case.gd"
## Verifies SaveManager atomic save/load, backup recovery, invalid save rejection,
## and legacy web v1 save migration into Godot v2 format.

const TEST_SAVE_DIR := "user://test_saves_phase0"


func run() -> void:
	ContentRegistry.load_all()
	SaveManager.set_save_dir(TEST_SAVE_DIR)
	SaveManager.delete_save()

	# 1. Round-trip v2 save & rolling .bak creation
	GameManager.start_new_life(false)
	GameState.player["age"] = 17
	GameState.player["gold"] = 123
	GameState.world = {"mood": "calm", "harvest": "fair"}
	assert_true(SaveManager.save_game(), "initial v2 save succeeds")
	assert_true(FileAccess.file_exists(SaveManager.slot_path()), "primary slot_0.json exists")

	# Second save should rotate first into .bak
	GameState.player["age"] = 19
	assert_true(SaveManager.save_game(), "second v2 save succeeds")
	assert_true(FileAccess.file_exists(SaveManager.backup_path()), "backup slot_0.bak created")

	GameState.reset_all()
	assert_false(GameState.has_active_life(), "GameState cleared after reset_all")
	assert_true(SaveManager.load_game(), "load_game restores saved life")
	assert_eq(GameState.get_age(), 19, "restored age matches latest save")
	assert_eq(int(GameState.player["gold"]), 123, "restored gold matches latest save")
	assert_eq(str(GameState.world.get("mood", "")), "calm", "world state persisted")

	# 2. Corrupt primary save falls back cleanly to .bak (age 17)
	var f := FileAccess.open(SaveManager.slot_path(), FileAccess.WRITE)
	f.store_string("{ invalid json !!!")
	f.close()
	GameState.reset_all()
	assert_true(SaveManager.load_game(), "corrupt primary save falls back to .bak")
	assert_eq(GameState.get_age(), 17, "restored age from .bak matches previous snapshot")

	# 3. Invalid save import returns error without overwriting current state
	var bad_err := SaveManager.import_save_text("not json", false)
	assert_not_empty(bad_err, "invalid JSON import returns error")
	var wrong_shape_err := SaveManager.import_save_text("{\"hello\": 1}", false)
	assert_not_empty(wrong_shape_err, "non-save JSON returns error")
	assert_eq(GameState.get_age(), 17, "failed import did not clobber GameState")

	# 4. Legacy web v1 export migration (p.pills, p.tech, dangling __battle__, unknown item)
	var legacy_web_save := JSON.stringify({
		"game": "cultivation-life",
		"version": 1,
		"meta": {
			"karma": 180,
			"lives": 3,
			"spent": 40,
			"upgrades": {"t_savings": true, "deleted_upgrade": true},
			"achievements": {"first_breath": 2, "deleted_ach": 1}
		},
		"p": {
			"name": "Chen Yu",
			"age": 24,
			"lifespan": 85,
			"realm": 1,
			"root": 0,
			"pills": 2,
			"tech": {"three_foot_sword": 12},
			"techEquip": ["three_foot_sword"],
			"inv": {"healing_pill": 3, "nonexistent_item": 5},
			"equip": {"weapon": "nonexistent_item"},
			"sect": "Azure Cloud Sect",
			"sectRank": 1,
			"merit": 200,
			"pending": "__battle__",
			"stats": {"health": 90, "intelligence": 60, "luck": 55, "karma": 62},
			"log": [{"age": 0, "text": "Born."}]
		}
	})

	var mig_err := SaveManager.import_save_text(legacy_web_save, true)
	assert_eq(mig_err, "", "legacy web v1 save imports without error")
	assert_eq(str(GameState.player["name"]), "Chen Yu", "migrated name preserved")
	assert_eq(int(GameState.player["inv"].get("healing_pill", 0)), 3, "valid item preserved")
	assert_false(GameState.player["inv"].has("nonexistent_item"), "unknown item stripped")
	assert_eq(GameState.player["equip"]["weapon"], null, "unowned weapon slot cleared")
	assert_eq(GameState.player["pending"], null, "dangling __battle__ cleared")
	assert_false(GameState.player.has("tech"), "legacy p.tech removed")
	assert_eq((GameState.player["paths"] as Array).size(), 1, "legacy tech migrated into paths")
	assert_eq(str(GameState.player["paths"][0]["id"]), "three_foot_sword", "migrated path id preserved")
	assert_true(GameState.meta["upgrades"].has("t_savings"), "valid karma upgrade kept")
	assert_false(GameState.meta["upgrades"].has("deleted_upgrade"), "invalid karma upgrade stripped")
	assert_true(GameState.meta["achievements"].has("first_breath"), "valid achievement kept")
	assert_false(GameState.meta["achievements"].has("deleted_ach"), "invalid achievement stripped")

	# 5. Starting a new life after app restart preserves persisted meta (Blocker 1 regression)
	GameState.meta["karma"] = 250
	GameState.meta["lives"] = 4
	GameState.meta["upgrades"] = {"t_savings": true}
	GameState.meta["achievements"] = {"first_breath": 2}
	assert_true(SaveManager.save_game(), "save with populated meta succeeds")
	GameState.reset_all()
	assert_eq(int(GameState.meta["karma"]), 0, "runtime meta reset before New Life")
	GameManager.start_new_life(false)
	assert_eq(int(GameState.meta["karma"]), 250, "start_new_life preserves persisted karma")
	assert_eq(int(GameState.meta["lives"]), 5, "start_new_life increments persisted lives to 5")
	assert_true(GameState.meta["upgrades"].has("t_savings"), "start_new_life preserves persisted upgrades")
	assert_true(GameState.meta["achievements"].has("first_breath"), "start_new_life preserves persisted achievements")

	# 6. Future save version rejection & malformed nested types safety
	var future_err := SaveManager.import_save_text(JSON.stringify({
		"game": "cultivation-life",
		"save_version": 99,
		"meta": {"karma": 10},
		"player": {"age": 1, "realm": 0, "root": 0, "stats": {"health": 80}, "log": []}
	}), false)
	assert_not_empty(future_err, "future save_version rejected")

	var bad_root_err := SaveManager.import_save_text(JSON.stringify({
		"game": "cultivation-life",
		"save_version": 2,
		"meta": {"karma": 10},
		"player": {"age": 1, "realm": 0, "root": "fire", "stats": {"health": 80}, "log": []}
	}), false)
	assert_not_empty(bad_root_err, "non-numeric root rejected safely")

	var malformed_nested := JSON.stringify({
		"game": "cultivation-life",
		"save_version": 2,
		"meta": {"karma": 50, "lives": 2, "spent": 0, "upgrades": {}, "achievements": {}},
		"world": null,
		"player": {
			"name": "Tester [Bracket]",
			"age": 12,
			"lifespan": 80,
			"realm": 1,
			"root": 0,
			"rankV": 22,
			"paths": [
				{"id": "three_foot_sword", "origin": "three_foot_sword", "years": 10, "tier": 2, "picks": ["three_foot_sword_r1a", "fake_skill_id"]},
				{"id": "deleted_manual", "origin": "deleted_manual", "years": 5, "tier": 1, "picks": []}
			],
			"stats": {"health": 85, "intelligence": 50, "luck": 50, "karma": 50},
			"log": ["bad_string_entry", {"age": 5, "text": "Valid entry"}]
		}
	})
	var nest_err := SaveManager.import_save_text(malformed_nested, false)
	assert_eq(nest_err, "", "malformed non-critical nested fields sanitize without crashing")
	assert_eq((GameState.player["log"] as Array).size(), 1, "non-Dictionary log entries stripped")
	assert_eq((GameState.player["paths"] as Array).size(), 1, "deleted manual stripped even when rankV >= 22")
	assert_eq((GameState.player["paths"][0]["picks"] as Array).size(), 1, "fake skill stripped even when rankV >= 22")

	# Restore default save dir and clean test dir
	SaveManager.delete_save()
	SaveManager.set_save_dir(SaveManager.DEFAULT_SAVE_DIR)
