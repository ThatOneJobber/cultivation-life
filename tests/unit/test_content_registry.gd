extends "res://tests/test_case.gd"
## Verifies ContentRegistry loads active data/*.json files, excludes orphaned
## legacy files (techniques.json), normalizes numbers, and passes validation.


func run() -> void:
	var ok := ContentRegistry.load_all()
	assert_true(ok, "ContentRegistry.load_all() should succeed")
	assert_empty(ContentRegistry.validation_errors, "validation_errors should be empty")

	var summary := ContentRegistry.get_summary()
	assert_eq(summary["root_files"], 21, "21 root JSON files loaded")
	assert_eq(summary["event_files"], 33, "33 active event files loaded (excluding orphaned techniques.json)")
	assert_eq(summary["events"], 407, "407 active events loaded")
	assert_eq(summary["realms"], 11, "11 realms")
	assert_eq(summary["roots"], 6, "6 spiritual roots")
	assert_eq(summary["items"], 67, "67 items")
	assert_eq(summary["paths"], 107, "107 cultivation manuals")
	assert_eq(summary["skills"], 2493, "2493 skills")
	assert_eq(summary["sects"], 7, "7 sects")
	assert_eq(summary["missions"], 31, "31 sect missions")
	assert_eq(summary["enemies"], 33, "33 enemies")
	assert_eq(summary["dungeons"], 11, "11 dungeons")
	assert_eq(summary["talents"], 16, "16 talents")
	assert_eq(summary["statuses"], 12, "12 statuses")
	assert_eq(summary["quests"], 27, "27 quests")
	assert_eq(summary["karma_nodes"], 16, "16 karma nodes")
	assert_eq(summary["achievements"], 68, "68 achievements")

	# Verify integer normalization (JSON float -> int)
	assert_eq(typeof(ContentRegistry.realms[0]["life"]), TYPE_INT, "realms[0].life normalized to int")
	assert_eq(typeof(ContentRegistry.realms[1]["need"]), TYPE_INT, "realms[1].need normalized to int")

	# Verify active event from methods.json was loaded instead of orphaned events/techniques.json
	var ev := ContentRegistry.get_event("scripture_pavilion")
	assert_not_empty(ev, "scripture_pavilion event exists")
	var first_fx: Dictionary = ev["choices"][0]["outcomes"][0]["effects"]
	assert_true(first_fx.has("learnPath"), "scripture_pavilion uses modern learnPath, not orphaned learn")
	assert_false(first_fx.has("learn"), "scripture_pavilion must not carry obsolete learn key")
