extends Node
## Controls discrete time advancement across all simulation systems.
## Phase 0 provides the core yearly tick API and signals; Phase 1-3 systems
## connect to `year_advancing` / `year_advanced` without duplicating time loops.


func can_advance() -> bool:
	return GameState.is_alive() and GameState.player.get("pending", null) == null


func advance_years(years: int = 1) -> int:
	if years <= 0 or not can_advance():
		return 0
	var advanced: int = 0
	for _i in range(years):
		if not can_advance():
			break
		var current_age: int = GameState.get_age()
		var target_age: int = current_age + 1
		EventBus.year_advancing.emit(current_age, target_age)
		if not can_advance():
			break
		GameState.player["age"] = target_age
		GameState.player["meditated"] = false
		GameState.player["duty"] = false
		GameState.player["social"] = 0
		GameState.player["acts"] = 0
		GameState.player["affairs"] = 0
		advanced += 1
		EventBus.year_advanced.emit(target_age, 1)
	return advanced
