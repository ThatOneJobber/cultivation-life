extends "res://tests/test_case.gd"
## Verifies TimeManager year advancement, signal emission, and guards.


func run() -> void:
	GameManager.initialize_core()
	GameManager.start_new_life(false)

	var advancing_calls: Array = []
	var advanced_calls: Array = []
	var on_advancing := func(cur_age: int, tgt_age: int) -> void: advancing_calls.append([cur_age, tgt_age])
	var on_advanced := func(new_age: int, delta: int) -> void: advanced_calls.append([new_age, delta])
	EventBus.year_advancing.connect(on_advancing)
	EventBus.year_advanced.connect(on_advanced)

	GameState.player["meditated"] = true
	GameState.player["duty"] = true
	GameState.player["social"] = 2
	GameState.player["acts"] = 3
	GameState.player["affairs"] = 1

	assert_true(TimeManager.can_advance(), "can_advance should be true for alive life without pending")
	var moved := TimeManager.advance_years(1)
	assert_eq(moved, 1, "advance_years(1) returns 1")
	assert_eq(GameState.get_age(), 1, "age increments to 1")
	assert_false(bool(GameState.player["meditated"]), "yearly flag meditated resets")
	assert_false(bool(GameState.player["duty"]), "yearly flag duty resets")
	assert_eq(int(GameState.player["social"]), 0, "yearly social budget resets")
	assert_eq(int(GameState.player["acts"]), 0, "yearly acts budget resets")
	assert_eq(int(GameState.player["affairs"]), 0, "yearly affairs budget resets")
	assert_eq(advancing_calls.size(), 1, "year_advancing emitted once")
	assert_eq(advanced_calls.size(), 1, "year_advanced emitted once")

	# Multi-year advance
	moved = TimeManager.advance_years(3)
	assert_eq(moved, 3, "advance_years(3) advances 3 years")
	assert_eq(GameState.get_age(), 4, "age reaches 4")

	# year_advancing listener cancelling advancement
	var cancel_listener := func(_cur: int, _tgt: int) -> void: GameState.player["pending"] = "blocked"
	EventBus.year_advancing.connect(cancel_listener)
	assert_eq(TimeManager.advance_years(1), 0, "listener setting pending cancels year advance")
	assert_eq(GameState.get_age(), 4, "age remains 4 when cancelled")
	EventBus.year_advancing.disconnect(cancel_listener)
	GameState.player["pending"] = null

	# Pending event blocks advancement
	GameState.player["pending"] = "fever"
	assert_false(TimeManager.can_advance(), "pending blocks time advancement")
	assert_eq(TimeManager.advance_years(1), 0, "advance_years returns 0 while pending")

	# Dead character blocks advancement
	GameState.player["pending"] = null
	GameState.player["alive"] = false
	assert_false(TimeManager.can_advance(), "dead character cannot advance")
	assert_eq(TimeManager.advance_years(1), 0, "advance_years returns 0 when dead")

	EventBus.year_advancing.disconnect(on_advancing)
	EventBus.year_advanced.disconnect(on_advanced)
